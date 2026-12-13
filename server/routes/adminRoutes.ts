import { Router } from 'express';
import platformSettingsRoutes, { loadPlatformCommissionFromDB } from './admin/platformSettingsRoutes.js';
import securityAdminRoutes from './admin/securityAdminRoutes.js';
import projectModerationRoutes, { generateDefaultSecureFiles, getMergedProjects } from './admin/projectModerationRoutes.js';
import userSellerRoutes, { getMergedUsers, getMergedSellers } from './admin/userSellerRoutes.js';
import aiSentinelRoutes from './admin/aiSentinelRoutes.js';

const router = Router();

// Mount modular sub-routers for admin operations
router.use(platformSettingsRoutes);
router.use(securityAdminRoutes);
router.use(projectModerationRoutes);
router.use(userSellerRoutes);
router.use(aiSentinelRoutes);

// Re-export utility helpers for external consumers
export {
  loadPlatformCommissionFromDB,
  generateDefaultSecureFiles,
  getMergedProjects,
  getMergedUsers,
  getMergedSellers
};

export default router;
