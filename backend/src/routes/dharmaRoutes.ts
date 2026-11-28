import {
  getBlockedUsers,
  blockDharmaUser,
  unblockDharmaUser,
} from '../controllers/dharmaSafetyController';

import { Router } from 'express';

import {
  getDharmaCategories,
  getDharmaQuestions,
  getDharmaQuestionById,
  createDharmaQuestion,
  createDharmaAnswer,
  getMyDharmaAnswer,
  updateMyDharmaAnswer,
    toggleDharmaHelpfulVote,
      reportDharmaContent,
       reviewDharmaReport,
       getAdminDharmaReports,
       
} from '../controllers/dharmaController';

import {
  authenticateToken,
    optionalAuthenticateToken,
} from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/adminMiddleware';

const router = Router();

// ========================================
// PUBLIC ROUTES
// ========================================

// Get available Dharma categories
router.get('/categories', getDharmaCategories);

// Get approved questions with filters
router.get('/questions', optionalAuthenticateToken, getDharmaQuestions);

// Get a specific question and its answers
router.get(
  '/questions/:id',
  optionalAuthenticateToken,
  getDharmaQuestionById
);


router.post(
  '/questions/:id/answers',
  authenticateToken,
  createDharmaAnswer
);
// ========================================
// HELPFUL VOTE
// ========================================

router.post(
  '/answers/:answerId/helpful',
  authenticateToken,
  toggleDharmaHelpfulVote
);
// ========================================
// REPORT QUESTION OR ANSWER
// ========================================

router.post(
  '/reports',
  authenticateToken,
  reportDharmaContent
);

// ========================================
// DHARMA REPORT MODERATION (ADMIN ONLY)
// ========================================

// View reported questions and answers
router.get(
  '/reports',
  authenticateToken,
  requireAdmin,
  getAdminDharmaReports
);

// Review, dismiss, or hide reported content
router.patch(
  '/reports/:id/review',
  authenticateToken,
  requireAdmin,
  reviewDharmaReport
);


// ========================================
// AUTHENTICATED ROUTES
// ========================================

// Submit a new question for admin approval
router.post(
  '/questions',
  authenticateToken,
  createDharmaQuestion
);

router.get(
  '/questions/:id/my-answer',
  authenticateToken,
  getMyDharmaAnswer
);
router.patch(
  '/questions/:id/my-answer',
  authenticateToken,
  updateMyDharmaAnswer
);
router.get('/blocks', authenticateToken, getBlockedUsers);
router.post('/blocks', authenticateToken, blockDharmaUser);
router.delete('/blocks/:userId', authenticateToken, unblockDharmaUser);
export default router;
