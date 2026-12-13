-- =========================================================================
-- SOUQVAB - CLEAN & UNIFIED PRODUCTION DATABASE SCHEMA (SINGLE SOURCE OF TRUTH)
-- =========================================================================
-- تم تنظيف وتوحيد المخطط بالكامل بدون أي تكرار أو تعارض:
-- 1. إزالة النسخة المكررة الثانية التي كانت تمسح وتعيد كتابة السياسات والتريجرات.
-- 2. مطابقة جميع الأعمدة والقيود مع مسارات SOUQVAB الفعلية (profiles, sellers, listings, orders, messages, support_tickets, custom_requests, system_settings, admin_config, bot_keys, audit_logs, sidebar_configs).
-- 3. حماية كاملة بالـ RLS على مستوى الواجهة مع صلاحيات service_role للخادم فقط، وتقليص الجداول غير الضرورية للحفاظ على الحصة المجانية في Supabase.
-- =========================================================================

-- =========================================================================
-- خطوة 0: تنظيف المشاهد والسياسات السابقة لمنع أي تضارب عند إعادة التشغيل
-- =========================================================================
DROP VIEW IF EXISTS public.projects CASCADE;
DROP VIEW IF EXISTS public.listings_with_seller CASCADE;
DROP VIEW IF EXISTS public.public_seller_profiles CASCADE;
DROP VIEW IF EXISTS public.public_sellers CASCADE;

DO $$
DECLARE
    tbl text;
    pol record;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'profiles', 'listings', 'sellers', 'custom_requests',
        'orders', 'direct_chats', 'messages', 'support_tickets',
        'system_settings', 'admin_config', 'bot_keys', 'audit_logs', 'sidebar_configs'
    ]) LOOP
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
            FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = tbl AND schemaname = 'public' LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
            END LOOP;
        END IF;
    END LOOP;
END $$;

-- =========================================================================
-- دوال التحقق من المشرفين (Hardened Security Definer with fixed search_path)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN (
        LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('aiwebcraft6@gmail.com', 'tarikcherak964@gmail.com', 'admin@aiwebcrafter.com')
        OR LOWER(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')) IN ('admin', 'super_admin')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN (
        LOWER(COALESCE(auth.jwt() ->> 'email', '')) IN ('aiwebcraft6@gmail.com', 'tarikcherak964@gmail.com', 'admin@aiwebcrafter.com')
        OR LOWER(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')) = 'super_admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;


-- =========================================================================
-- 1. جدول الحسابات الشخصية (profiles)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    phone TEXT,
    location TEXT,
    company TEXT,
    bio TEXT,
    role TEXT NOT NULL DEFAULT 'seller' CHECK (role IN ('seller', 'buyer', 'admin', 'super_admin')),
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own profile or admin" ON public.profiles
FOR SELECT TO authenticated
USING (
    id = auth.uid()
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Users insert own profile or admin" ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (
    (
        id = auth.uid()
        AND LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        AND role IN ('seller', 'buyer')
        AND is_verified = FALSE
    )
    OR public.is_admin()
);

CREATE POLICY "Users update own profile or admin" ON public.profiles
FOR UPDATE TO authenticated
USING (
    id = auth.uid()
    OR public.is_admin()
) WITH CHECK (
    id = auth.uid()
    OR public.is_admin()
);

CREATE POLICY "Admin delete profile" ON public.profiles
FOR DELETE TO authenticated
USING (public.is_admin());

CREATE POLICY "Service role full access profiles" ON public.profiles
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE VIEW public.public_seller_profiles
WITH (security_invoker = true) AS
SELECT
    id,
    full_name,
    avatar_url,
    bio,
    role,
    is_verified,
    created_at
FROM public.profiles
WHERE is_verified = TRUE;

GRANT SELECT ON public.public_seller_profiles TO anon, authenticated;

-- حماية الحقول الحساسة في profiles ضد أي تعديل من المستخدمين العاديين
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.id IS DISTINCT FROM OLD.id THEN
            RAISE EXCEPTION 'Security Alert: Profile id is immutable.';
        END IF;
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Security Alert: Regular users cannot modify their role.';
        END IF;
        IF NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
            RAISE EXCEPTION 'Security Alert: Regular users cannot modify verification status.';
        END IF;
        IF NEW.email IS DISTINCT FROM OLD.email THEN
            RAISE EXCEPTION 'Security Alert: Email modification must be handled through Supabase Auth.';
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- إنشاء/تحديث البروفايل تلقائياً عند التسجيل عبر Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    assigned_role TEXT;
    is_verified_status BOOLEAN;
BEGIN
    IF LOWER(NEW.email) IN ('aiwebcraft6@gmail.com', 'tarikcherak964@gmail.com', 'admin@aiwebcrafter.com')
       OR LOWER(COALESCE(NEW.raw_app_meta_data->>'role', '')) IN ('super_admin', 'superadmin') THEN
        assigned_role := 'super_admin';
        is_verified_status := TRUE;
    ELSIF LOWER(COALESCE(NEW.raw_app_meta_data->>'role', '')) = 'admin' THEN
        assigned_role := 'admin';
        is_verified_status := TRUE;
    ELSIF LOWER(COALESCE(NEW.raw_user_meta_data->>'role', '')) = 'buyer' THEN
        assigned_role := 'buyer';
        is_verified_status := FALSE;
    ELSE
        assigned_role := 'seller';
        is_verified_status := FALSE;
    END IF;

    INSERT INTO public.profiles (id, email, full_name, avatar_url, role, is_verified)
    VALUES (
        NEW.id,
        LOWER(NEW.email),
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'photo_url', ''),
        assigned_role,
        is_verified_status
    )
    ON CONFLICT (email) DO UPDATE SET
        full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
        role = CASE
            WHEN assigned_role IN ('super_admin', 'admin') THEN assigned_role
            WHEN profiles.role IN ('super_admin', 'admin') THEN profiles.role
            ELSE profiles.role
        END,
        updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- =========================================================================
-- 2. جدول البائعين وحسابات السحب المالي (sellers)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.sellers (
    id TEXT PRIMARY KEY DEFAULT ('seller_' || gen_random_uuid()::text),
    user_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    company TEXT,
    verified BOOLEAN DEFAULT FALSE,
    rating NUMERIC DEFAULT 5.0 CHECK (rating >= 0 AND rating <= 5),
    completed_deals INTEGER DEFAULT 0 CHECK (completed_deals >= 0),
    payout_method JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Sellers and admin view sellers" ON public.sellers
FOR SELECT TO authenticated USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Sellers insert own record" ON public.sellers
FOR INSERT TO authenticated WITH CHECK (
    (
        (user_id IS NULL OR user_id = auth.uid())
        AND LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        AND verified = FALSE
        AND COALESCE(rating, 5.0) = 5.0
        AND COALESCE(completed_deals, 0) = 0
    )
    OR public.is_admin()
);

CREATE POLICY "Sellers update own record" ON public.sellers
FOR UPDATE TO authenticated USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
) WITH CHECK (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Admin delete sellers" ON public.sellers
FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Service role full access sellers" ON public.sellers
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_seller_privileged_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.id IS DISTINCT FROM OLD.id THEN
            RAISE EXCEPTION 'Security Alert: Seller id is immutable.';
        END IF;
        IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
            RAISE EXCEPTION 'Security Alert: Seller user_id is immutable.';
        END IF;
        IF NEW.email IS DISTINCT FROM OLD.email THEN
            RAISE EXCEPTION 'Security Alert: Seller email is immutable.';
        END IF;
        IF NEW.verified IS DISTINCT FROM OLD.verified THEN
            RAISE EXCEPTION 'Security Alert: Seller verification can only be approved by administrators.';
        END IF;
        IF NEW.rating IS DISTINCT FROM OLD.rating THEN
            RAISE EXCEPTION 'Security Alert: Seller rating cannot be modified manually.';
        END IF;
        IF NEW.completed_deals IS DISTINCT FROM OLD.completed_deals THEN
            RAISE EXCEPTION 'Security Alert: Completed deals count is managed by the platform.';
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_seller_privileged_fields ON public.sellers;
CREATE TRIGGER trg_protect_seller_privileged_fields
    BEFORE UPDATE ON public.sellers
    FOR EACH ROW EXECUTE FUNCTION public.protect_seller_privileged_fields();

CREATE OR REPLACE VIEW public.public_sellers
WITH (security_invoker = true) AS
SELECT
    id,
    name,
    company,
    verified,
    rating,
    completed_deals,
    created_at
FROM public.sellers
WHERE verified = TRUE;

GRANT SELECT ON public.public_sellers TO anon, authenticated;

-- دوال المشرف الرسمية لتوثيق المستخدمين وتعيين الأدوار
CREATE OR REPLACE FUNCTION public.admin_verify_user(target_user_id UUID, verify_status BOOLEAN)
RETURNS JSONB AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only platform administrators can verify users.';
    END IF;

    UPDATE public.profiles
    SET is_verified = verify_status,
        updated_at = NOW()
    WHERE id = target_user_id;

    UPDATE public.sellers
    SET verified = verify_status,
        updated_at = NOW()
    WHERE user_id = target_user_id;

    RETURN jsonb_build_object('success', true, 'user_id', target_user_id, 'is_verified', verify_status);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(target_user_id UUID, new_role TEXT)
RETURNS JSONB AS $$
BEGIN
    IF NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only super administrators can modify user roles.';
    END IF;

    IF new_role NOT IN ('seller', 'buyer', 'admin', 'super_admin') THEN
        RAISE EXCEPTION 'Invalid role specified.';
    END IF;

    UPDATE public.profiles
    SET role = new_role,
        updated_at = NOW()
    WHERE id = target_user_id;

    RETURN jsonb_build_object('success', true, 'user_id', target_user_id, 'role', new_role);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;


-- =========================================================================
-- 3. جدول المنتجات والعروض (listings) - المصدر الوحيد للمنتجات
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.listings (
    id TEXT PRIMARY KEY,
    seller_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT 'Untitled Product',
    tagline TEXT,
    description TEXT,
    long_description TEXT,
    category TEXT DEFAULT 'Electronics',
    platform TEXT DEFAULT 'SOUQVAB',
    price NUMERIC DEFAULT 0 CHECK (price >= 0),
    asking_price NUMERIC DEFAULT 0 CHECK (asking_price >= 0),
    currency TEXT DEFAULT 'MAD',
    monthly_revenue NUMERIC DEFAULT 0 CHECK (monthly_revenue >= 0),
    monthly_profit NUMERIC DEFAULT 0 CHECK (monthly_profit >= 0),
    monthly_visitors INTEGER DEFAULT 0 CHECK (monthly_visitors >= 0),
    gallery TEXT[],
    tech_stack TEXT[],
    demo_url TEXT,
    video_url TEXT,
    image_url TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'sold', 'draft')),
    business_stage TEXT,
    asset_type TEXT,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public view approved listings" ON public.listings
FOR SELECT TO public USING (
    status IN ('approved', 'sold')
);

CREATE POLICY "Sellers and admin view listings" ON public.listings
FOR SELECT TO authenticated USING (
    seller_id = auth.uid()
    OR public.is_admin()
);

CREATE POLICY "Sellers insert own listings" ON public.listings
FOR INSERT TO authenticated WITH CHECK (
    (
        seller_id = auth.uid()
        AND status IN ('draft', 'pending')
        AND is_verified = FALSE
    )
    OR public.is_admin()
);

CREATE POLICY "Sellers update own listings" ON public.listings
FOR UPDATE TO authenticated USING (
    seller_id = auth.uid()
    OR public.is_admin()
) WITH CHECK (
    seller_id = auth.uid()
    OR public.is_admin()
);

CREATE POLICY "Sellers delete own listings" ON public.listings
FOR DELETE TO authenticated USING (
    seller_id = auth.uid()
    OR public.is_admin()
);

CREATE POLICY "Service role full access listings" ON public.listings
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_listing_insert_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.seller_id IS DISTINCT FROM auth.uid() THEN
            RAISE EXCEPTION 'Security Alert: You can only create listings for your own account.';
        END IF;
        IF NEW.status NOT IN ('draft', 'pending') THEN
            RAISE EXCEPTION 'Security Alert: New listings must be created in draft or pending status.';
        END IF;
        NEW.is_verified := FALSE;
    END IF;
    NEW.created_at := COALESCE(NEW.created_at, NOW());
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_listing_insert_fields ON public.listings;
CREATE TRIGGER trg_protect_listing_insert_fields
    BEFORE INSERT ON public.listings
    FOR EACH ROW EXECUTE FUNCTION public.protect_listing_insert_fields();

CREATE OR REPLACE FUNCTION public.protect_listing_privileged_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            RAISE EXCEPTION 'Security Alert: Listing status can only be modified by administrators or submit_listing_for_approval.';
        END IF;
        IF NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
            RAISE EXCEPTION 'Security Alert: Listing verification status can only be set by administrators.';
        END IF;
        IF NEW.seller_id IS DISTINCT FROM OLD.seller_id THEN
            RAISE EXCEPTION 'Security Alert: Listing ownership cannot be transferred directly.';
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_listing_privileged_fields ON public.listings;
CREATE TRIGGER trg_protect_listing_privileged_fields
    BEFORE UPDATE ON public.listings
    FOR EACH ROW EXECUTE FUNCTION public.protect_listing_privileged_fields();

CREATE OR REPLACE FUNCTION public.submit_listing_for_approval(target_listing_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_listing public.listings%ROWTYPE;
BEGIN
    SELECT * INTO v_listing FROM public.listings WHERE id = target_listing_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Listing not found.';
    END IF;
    IF v_listing.seller_id <> auth.uid() AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: You can only submit your own listings.';
    END IF;
    IF v_listing.status <> 'draft' AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Invalid Operation: Only draft listings can be submitted for approval.';
    END IF;

    UPDATE public.listings
    SET status = 'pending',
        updated_at = NOW()
    WHERE id = target_listing_id;

    RETURN jsonb_build_object('success', true, 'listing_id', target_listing_id, 'status', 'pending');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

GRANT EXECUTE ON FUNCTION public.submit_listing_for_approval(TEXT) TO authenticated;

CREATE OR REPLACE VIEW public.listings_with_seller
WITH (security_invoker = true) AS
SELECT
    l.id,
    l.seller_id,
    COALESCE(p.full_name, split_part(p.email, '@', 1)) AS seller_name,
    p.avatar_url AS seller_avatar,
    p.is_verified AS seller_verified,
    p.company AS seller_company,
    l.title,
    l.tagline,
    l.description,
    l.long_description,
    l.category,
    l.platform,
    l.price,
    l.asking_price,
    l.currency,
    l.monthly_revenue,
    l.monthly_profit,
    l.monthly_visitors,
    l.gallery,
    l.tech_stack,
    l.demo_url,
    l.video_url,
    l.image_url,
    l.status,
    l.business_stage,
    l.asset_type,
    l.is_verified,
    l.created_at,
    l.updated_at,
    l.data
FROM public.listings l
LEFT JOIN public.profiles p ON l.seller_id = p.id;

GRANT SELECT ON public.listings_with_seller TO anon, authenticated;

-- مشهد التوافق الخلفي فقط للقراءة (بدون تكرار جداول)
CREATE OR REPLACE VIEW public.projects
WITH (security_invoker = true) AS
SELECT
    l.id,
    l.seller_id,
    CASE
        WHEN (p.id = auth.uid() OR public.is_admin()) THEN p.email
        ELSE NULL
    END AS owner_email,
    COALESCE(p.full_name, split_part(p.email, '@', 1)) AS seller_name,
    p.avatar_url AS seller_avatar,
    p.is_verified AS seller_verified,
    l.title,
    l.tagline,
    l.description,
    l.asking_price,
    l.monthly_revenue,
    l.monthly_profit,
    l.category,
    l.status,
    COALESCE(l.data->'tech_stack', '{}'::jsonb) AS tech_stack,
    COALESCE(l.data->'business_overview', '{}'::jsonb) AS business_overview,
    COALESCE(l.data->'financial_overview', '{}'::jsonb) AS financial_overview,
    COALESCE(l.data->'secure_files', '[]'::jsonb) AS secure_files,
    l.created_at,
    l.updated_at,
    l.data
FROM public.listings l
LEFT JOIN public.profiles p ON l.seller_id = p.id;

GRANT SELECT ON public.projects TO anon, authenticated;


-- =========================================================================
-- 4. جدول الطلبات الخاصة (custom_requests)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.custom_requests (
    id TEXT PRIMARY KEY,
    project_name TEXT NOT NULL,
    project_type TEXT,
    buyer_email TEXT NOT NULL,
    buyer_name TEXT,
    buyer_phone TEXT,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'PENDING_REVIEW' CHECK (
        status IN (
            'PENDING_REVIEW', 'QUOTE_SENT', 'ACCEPTED', 'IN_DEVELOPMENT',
            'DELIVERED', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED'
        )
    ),
    budget TEXT,
    timeline TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.custom_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Buyers and admin view requests" ON public.custom_requests
FOR SELECT TO authenticated USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(buyer_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Buyers and admin insert requests" ON public.custom_requests
FOR INSERT TO authenticated WITH CHECK (
    (
        (user_id IS NULL OR user_id = auth.uid())
        AND LOWER(buyer_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        AND status = 'PENDING_REVIEW'
    )
    OR public.is_admin()
);

CREATE POLICY "Buyers and admin update requests" ON public.custom_requests
FOR UPDATE TO authenticated USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(buyer_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
) WITH CHECK (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(buyer_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Buyers and admin delete requests" ON public.custom_requests
FOR DELETE TO authenticated USING (
    (
        ((user_id IS NOT NULL AND user_id = auth.uid()) OR LOWER(buyer_email) = LOWER(COALESCE(auth.jwt() ->> 'email', '')))
        AND status IN ('PENDING_REVIEW', 'CANCELLED')
    )
    OR public.is_admin()
);

CREATE POLICY "Service role full access custom_requests" ON public.custom_requests
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_custom_request_status()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            RAISE EXCEPTION 'Security Alert: Only administrators can change custom request status.';
        END IF;
        IF NEW.buyer_email IS DISTINCT FROM OLD.buyer_email OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
            RAISE EXCEPTION 'Security Alert: Custom request buyer identity is immutable.';
        END IF;
        IF OLD.status NOT IN ('PENDING_REVIEW', 'CANCELLED') THEN
            RAISE EXCEPTION 'Security Alert: Custom request cannot be modified once reviewed.';
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_custom_request_status ON public.custom_requests;
CREATE TRIGGER trg_protect_custom_request_status
    BEFORE UPDATE ON public.custom_requests
    FOR EACH ROW EXECUTE FUNCTION public.protect_custom_request_status();


-- =========================================================================
-- 5. جدول الطلبات والضمان المالي (orders)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.orders (
    id TEXT PRIMARY KEY,
    listing_id TEXT,
    project_id TEXT,
    buyer_id TEXT,
    buyer_email TEXT NOT NULL,
    seller_id TEXT,
    seller_email TEXT NOT NULL,
    amount NUMERIC NOT NULL DEFAULT 0 CHECK (amount >= 0),
    commission_amount NUMERIC NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
    net_seller_amount NUMERIC NOT NULL DEFAULT 0 CHECK (net_seller_amount >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN (
            'pending', 'payment_confirmed', 'escrow_funded',
            'in_transfer', 'delivered', 'completed', 'disputed', 'refunded', 'cancelled'
        )
    ),
    payment_method TEXT,
    delivery_status TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants and admin view orders" ON public.orders
FOR SELECT TO authenticated USING (
    (buyer_id IS NOT NULL AND buyer_id = auth.uid()::text)
    OR (seller_id IS NOT NULL AND seller_id = auth.uid()::text)
    OR LOWER(buyer_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR LOWER(seller_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Service role full access orders" ON public.orders
FOR ALL TO service_role USING (true) WITH CHECK (true);


-- =========================================================================
-- 6. جدول الرسائل المباشرة (messages) - مصدر وحيد بدون تكرار direct_chats
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.messages (
    id TEXT PRIMARY KEY DEFAULT ('msg_' || gen_random_uuid()::text),
    sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    receiver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    sender_email TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    project_id TEXT,
    content TEXT NOT NULL,
    read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants view messages" ON public.messages
FOR SELECT TO authenticated USING (
    sender_id = auth.uid()
    OR receiver_id = auth.uid()
    OR LOWER(sender_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR LOWER(recipient_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Users insert messages as verified sender" ON public.messages
FOR INSERT TO authenticated WITH CHECK (
    (
        (sender_id IS NULL OR sender_id = auth.uid())
        AND LOWER(sender_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    )
    OR public.is_admin()
);

CREATE POLICY "Receiver update message read status" ON public.messages
FOR UPDATE TO authenticated USING (
    receiver_id = auth.uid()
    OR LOWER(recipient_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
) WITH CHECK (
    receiver_id = auth.uid()
    OR LOWER(recipient_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Admin delete messages" ON public.messages
FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Service role full access messages" ON public.messages
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_message_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.receiver_id IS DISTINCT FROM OLD.receiver_id
           OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
           OR NEW.sender_email IS DISTINCT FROM OLD.sender_email
           OR NEW.recipient_email IS DISTINCT FROM OLD.recipient_email
           OR NEW.content IS DISTINCT FROM OLD.content
           OR NEW.project_id IS DISTINCT FROM OLD.project_id THEN
            RAISE EXCEPTION 'Security Alert: Message content and participants are immutable. Only read status can change.';
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_message_fields ON public.messages;
CREATE TRIGGER trg_protect_message_fields
    BEFORE UPDATE ON public.messages
    FOR EACH ROW EXECUTE FUNCTION public.protect_message_fields();


-- =========================================================================
-- 7. جدول تذاكر الدعم الفني (support_tickets)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email TEXT,
    sender_name TEXT,
    sender_email TEXT NOT NULL,
    sender_role TEXT,
    subject TEXT,
    category TEXT,
    priority TEXT DEFAULT 'medium',
    status TEXT DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED')),
    messages JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ticket owner and admin view tickets" ON public.support_tickets
FOR SELECT TO authenticated USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(sender_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Ticket owner and admin insert tickets" ON public.support_tickets
FOR INSERT TO authenticated WITH CHECK (
    (
        (user_id IS NULL OR user_id = auth.uid())
        AND LOWER(sender_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
        AND status = 'OPEN'
    )
    OR public.is_admin()
);

CREATE POLICY "Ticket owner and admin update tickets" ON public.support_tickets
FOR UPDATE TO authenticated USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(sender_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
) WITH CHECK (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR LOWER(sender_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.is_admin()
);

CREATE POLICY "Admin delete support_tickets" ON public.support_tickets
FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Service role full access support_tickets" ON public.support_tickets
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_support_ticket_fields()
RETURNS TRIGGER AS $$
DECLARE
    old_len INT;
    new_len INT;
    i INT;
BEGIN
    IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' OR current_user = 'service_role') THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.user_id IS DISTINCT FROM OLD.user_id
           OR NEW.user_email IS DISTINCT FROM OLD.user_email
           OR NEW.sender_email IS DISTINCT FROM OLD.sender_email
           OR NEW.sender_role IS DISTINCT FROM OLD.sender_role
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.status IS DISTINCT FROM OLD.status
           OR NEW.priority IS DISTINCT FROM OLD.priority THEN
            RAISE EXCEPTION 'Security Alert: Ticket metadata and status can only be changed by administrators.';
        END IF;

        IF NEW.messages IS DISTINCT FROM OLD.messages THEN
            old_len := COALESCE(jsonb_array_length(OLD.messages), 0);
            new_len := COALESCE(jsonb_array_length(NEW.messages), 0);
            IF new_len < old_len THEN
                RAISE EXCEPTION 'Security Alert: Ticket message history cannot be deleted.';
            END IF;
            IF old_len > 0 THEN
                FOR i IN 0..(old_len - 1) LOOP
                    IF (OLD.messages->i) IS DISTINCT FROM (NEW.messages->i) THEN
                        RAISE EXCEPTION 'Security Alert: Existing ticket messages are immutable.';
                    END IF;
                END LOOP;
            END IF;
        END IF;
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_support_ticket_fields ON public.support_tickets;
CREATE TRIGGER trg_protect_support_ticket_fields
    BEFORE UPDATE ON public.support_tickets
    FOR EACH ROW EXECUTE FUNCTION public.protect_support_ticket_fields();

CREATE OR REPLACE FUNCTION public.add_ticket_reply(p_ticket_id TEXT, p_reply_text TEXT)
RETURNS JSONB AS $$
DECLARE
    v_ticket public.support_tickets%ROWTYPE;
    v_user_email TEXT;
    v_user_role TEXT;
    v_new_message JSONB;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Access Denied: Authentication required.';
    END IF;

    SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Support ticket not found.';
    END IF;

    IF (v_ticket.user_id IS NOT NULL AND v_ticket.user_id <> auth.uid())
       AND LOWER(v_ticket.sender_email) <> LOWER(COALESCE(auth.jwt() ->> 'email', ''))
       AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: You do not have permission to reply to this ticket.';
    END IF;

    IF trim(COALESCE(p_reply_text, '')) = '' THEN
        RAISE EXCEPTION 'Reply text cannot be empty.';
    END IF;

    v_user_email := COALESCE(auth.jwt() ->> 'email', 'user');
    v_user_role := CASE WHEN public.is_admin() THEN 'admin' ELSE 'user' END;

    v_new_message := jsonb_build_object(
        'id', 'msg_' || gen_random_uuid()::text,
        'sender_id', auth.uid(),
        'sender_email', v_user_email,
        'sender_role', v_user_role,
        'content', p_reply_text,
        'created_at', NOW()
    );

    UPDATE public.support_tickets
    SET messages = COALESCE(messages, '[]'::jsonb) || jsonb_build_array(v_new_message),
        status = CASE WHEN public.is_admin() THEN 'WAITING_USER' ELSE 'OPEN' END,
        updated_at = NOW()
    WHERE id = p_ticket_id;

    RETURN jsonb_build_object('success', true, 'ticket_id', p_ticket_id, 'message', v_new_message);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

GRANT EXECUTE ON FUNCTION public.add_ticket_reply(TEXT, TEXT) TO authenticated;


-- =========================================================================
-- 8. جدول إعدادات النظام (system_settings)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read public settings" ON public.system_settings
FOR SELECT TO public USING (is_public = TRUE);

CREATE POLICY "Admin read all settings" ON public.system_settings
FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Admin write system_settings" ON public.system_settings
FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Service role write system_settings" ON public.system_settings
FOR ALL TO service_role USING (true) WITH CHECK (true);

INSERT INTO public.system_settings (key, value, is_public)
VALUES ('platform_commission', '7', TRUE)
ON CONFLICT (key) DO NOTHING;


-- =========================================================================
-- 9. جداول الإدارة والأمان (Service Role Only)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.admin_config (
    id SERIAL PRIMARY KEY,
    admin_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    admin_email TEXT UNIQUE NOT NULL,
    passcode_hash TEXT,
    allowed_ips TEXT[] DEFAULT ARRAY[]::TEXT[],
    settings JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.admin_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role only access admin_config" ON public.admin_config
FOR ALL TO service_role USING (true) WITH CHECK (true);


CREATE TABLE IF NOT EXISTS public.bot_keys (
    bot_id TEXT PRIMARY KEY,
    encrypted_key TEXT NOT NULL,
    fallback_keys TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.bot_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role only access bot_keys" ON public.bot_keys
FOR ALL TO service_role USING (true) WITH CHECK (true);


CREATE TABLE IF NOT EXISTS public.audit_logs (
    id TEXT PRIMARY KEY DEFAULT ('aud_' || gen_random_uuid()::text),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email TEXT,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    details TEXT,
    ip_address TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    data JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin view audit_logs" ON public.audit_logs
FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Service role insert audit_logs" ON public.audit_logs
FOR INSERT TO service_role WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_audit_logs_immutability()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Security Alert: Audit logs are strictly immutable and cannot be updated or deleted.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_protect_audit_logs_immutability ON public.audit_logs;
CREATE TRIGGER trg_protect_audit_logs_immutability
    BEFORE UPDATE OR DELETE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.protect_audit_logs_immutability();


-- =========================================================================
-- 10. جدول القوائم الجانبية (sidebar_configs)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.sidebar_configs (
    id TEXT PRIMARY KEY,
    section_title JSONB NOT NULL,
    required_role TEXT NOT NULL DEFAULT 'all' CHECK (required_role IN ('all', 'buyer', 'seller', 'admin', 'super_admin')),
    display_order INTEGER DEFAULT 1,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.sidebar_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Role-based select sidebar configs" ON public.sidebar_configs
FOR SELECT TO public
USING (
    required_role IN ('buyer', 'all')
    OR (
        auth.uid() IS NOT NULL
        AND (
            public.is_admin()
            OR required_role = 'seller'
        )
    )
    OR public.is_admin()
);

CREATE POLICY "Admin modify sidebar configs" ON public.sidebar_configs
FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Service role modify sidebar configs" ON public.sidebar_configs
FOR ALL TO service_role USING (true) WITH CHECK (true);


-- =========================================================================
-- 11. الفهارس الأساسية لتسريع الاستعلامات
-- =========================================================================
CREATE INDEX IF NOT EXISTS idx_listings_status ON public.listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_seller_id ON public.listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_sellers_user_id ON public.sellers(user_id);
CREATE INDEX IF NOT EXISTS idx_sellers_email ON public.sellers(email);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON public.orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller_id ON public.orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_id ON public.messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON public.support_tickets(user_id);
