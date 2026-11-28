import { Response } from 'express';
import { pool } from '../db';
import { AuthRequest } from '../middleware/authMiddleware';
function validId(value: unknown): number | null {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) return null;
  if (!/^[1-9]\d*$/.test(String(value))) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) &&
    id > 0 &&
    id <= 2147483647
    ? id
    : null;
}
function failure(res: Response) {
  console.error('Dharma safety operation failed');
  return res.status(500).json({
    success: false,
    message: 'Unable to complete request',
  });
}
export const getBlockedUsers = async (
  req: AuthRequest,
  res: Response
) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const userId = validId(req.user?.userId);
  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }
  try {
    const result = await pool.query(
      `SELECT
         b.blocked_user_id AS user_id,
         u.full_name AS devotee_name,
         b.created_at
       FROM dharma_user_blocks b
       JOIN users u ON u.id = b.blocked_user_id
       WHERE b.blocker_user_id = $1
       ORDER BY b.created_at DESC, b.blocked_user_id`,
      [userId]
    );
    return res.json({
      success: true,
      blockedUsers: result.rows,
    });
  } catch {
    return failure(res);
  }
};
export const blockDharmaUser = async (
  req: AuthRequest,
  res: Response
) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const userId = validId(req.user?.userId);
  const contentId = validId(req.body?.content_id);
  const contentType = req.body?.content_type;
  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }
  if (
    !contentId ||
    !['question', 'answer'].includes(contentType)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid content',
    });
  }
  try {
    const targetQuery = contentType === 'question'
      ? `SELECT q.user_id
         FROM dharma_questions q
         JOIN users u ON u.id = q.user_id
         WHERE q.id = $2
           AND q.status = 'approved'
           AND u.role = 'devotee'`
      : `SELECT a.user_id
         FROM dharma_answers a
         JOIN dharma_questions q ON q.id = a.question_id
         JOIN users u ON u.id = a.user_id
         WHERE a.id = $2
           AND a.status = 'approved'
           AND a.answer_type = 'community'
           AND q.status = 'approved'
           AND u.role = 'devotee'`;
    const result = await pool.query(
      `WITH target AS (${targetQuery})
       INSERT INTO dharma_user_blocks
         (blocker_user_id, blocked_user_id)
       SELECT $1, user_id
       FROM target
       WHERE user_id <> $1
       ON CONFLICT
         (blocker_user_id, blocked_user_id)
       DO UPDATE SET
         blocked_user_id = EXCLUDED.blocked_user_id
       RETURNING blocked_user_id`,
      [userId, contentId]
    );
    if (!result.rows.length) {
      return res.status(400).json({
        success: false,
        message: 'This user cannot be blocked',
      });
    }
    return res.json({
      success: true,
      blockedUserId: result.rows[0].blocked_user_id,
    });
  } catch {
    return failure(res);
  }
};
export const unblockDharmaUser = async (
  req: AuthRequest,
  res: Response
) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const userId = validId(req.user?.userId);
  const targetId = validId(req.params.userId);
  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }
  if (!targetId || targetId === userId) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user',
    });
  }
  try {
    await pool.query(
      `DELETE FROM dharma_user_blocks
       WHERE blocker_user_id = $1
         AND blocked_user_id = $2`,
      [userId, targetId]
    );
    return res.json({ success: true });
  } catch {
    return failure(res);
  }
};
export const getDharmaSuspensions = async (
  req: AuthRequest,
  res: Response
) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const adminId = validId(req.user?.userId);
  if (!adminId || req.user?.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin access required',
    });
  }
  try {
    const admin = await pool.query(
      `SELECT id FROM users
       WHERE id = $1 AND role = 'admin'`,
      [adminId]
    );
    if (!admin.rows.length) {
      return res.status(403).json({
        success: false,
        message: 'Admin access required',
      });
    }
    const result = await pool.query(
      `SELECT s.user_id,
              u.full_name AS devotee_name,
              s.reason,
              s.is_active,
              s.created_at,
              s.updated_at
       FROM dharma_user_suspensions s
       JOIN users u ON u.id = s.user_id
       WHERE s.is_active = TRUE
       ORDER BY s.updated_at DESC
       LIMIT 200`
    );
    return res.json({
      success: true,
      suspensions: result.rows,
    });
  } catch {
    return failure(res);
  }
};
export const setDharmaSuspension = async (
  req: AuthRequest,
  res: Response
) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const adminId = validId(req.user?.userId);
  const targetId = validId(req.params.userId);
  const active = req.body?.is_active;
  const reason = req.body?.reason;
  if (!adminId || req.user?.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin access required',
    });
  }
  if (
    !targetId ||
    targetId === adminId ||
    typeof active !== 'boolean' ||
    (active && (
      typeof reason !== 'string' ||
      reason.trim().length < 1 ||
      reason.length > 500 ||
      /[\u0000-\u001F\u007F]/.test(reason)
    ))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid suspension request',
    });
  }
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        "SET LOCAL lock_timeout = '5s'"
      );
      await client.query(
        "SET LOCAL statement_timeout = '15s'"
      );
      const admin = await client.query(
        `SELECT id FROM users
         WHERE id = $1 AND role = 'admin'`,
        [adminId]
      );
      if (!admin.rows.length) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          success: false,
          message: 'Admin access required',
        });
      }
      const target = await client.query(
        `SELECT id FROM users
         WHERE id = $1 AND role = 'devotee'
         FOR UPDATE`,
        [targetId]
      );
      if (!target.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: 'Devotee not found',
        });
      }
      if (active) {
        await client.query(
          `INSERT INTO dharma_user_suspensions
             (user_id, suspended_by, reason, is_active)
           VALUES ($1, $2, $3, TRUE)
           ON CONFLICT (user_id)
           DO UPDATE SET
             suspended_by = EXCLUDED.suspended_by,
             reason = EXCLUDED.reason,
             is_active = TRUE,
             updated_at = NOW()`,
          [targetId, adminId, reason.trim()]
        );
      } else {
        await client.query(
          `UPDATE dharma_user_suspensions
           SET is_active = FALSE,
               updated_at = NOW()
           WHERE user_id = $1`,
          [targetId]
        );
      }
      await client.query('COMMIT');
      return res.json({
        success: true,
        is_active: active,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch {
    return failure(res);
  }
};