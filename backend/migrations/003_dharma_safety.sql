-- Dharma community safety migration.
-- Already applied to the current production database.
-- Do not execute again against that database.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
CREATE TABLE public.dharma_user_blocks (
    blocker_user_id INTEGER NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    blocked_user_id INTEGER NOT NULL
        REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT dharma_user_blocks_pk
        PRIMARY KEY (blocker_user_id, blocked_user_id),
    CONSTRAINT dharma_no_self_block
        CHECK (blocker_user_id <> blocked_user_id)
);
CREATE INDEX idx_dharma_blocks_blocked_user
    ON public.dharma_user_blocks(blocked_user_id);
CREATE TABLE public.dharma_user_suspensions (
    user_id INTEGER PRIMARY KEY
        REFERENCES public.users(id) ON DELETE CASCADE,
    suspended_by INTEGER
        REFERENCES public.users(id) ON DELETE SET NULL,
    reason VARCHAR(500) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT dharma_suspension_reason_check
        CHECK (CHAR_LENGTH(BTRIM(reason)) BETWEEN 1 AND 500),
    CONSTRAINT dharma_no_self_suspension
        CHECK (user_id <> suspended_by)
);
CREATE INDEX idx_dharma_suspensions_admin
    ON public.dharma_user_suspensions(suspended_by);
CREATE OR REPLACE FUNCTION
    public.enforce_dharma_posting_suspension()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF NEW.user_id IS NULL THEN
        RETURN NEW;
    END IF;
    IF TG_TABLE_NAME = 'dharma_answers' THEN
        IF NEW.answer_type <> 'community' THEN
            RETURN NEW;
        END IF;
        IF TG_OP = 'UPDATE' THEN
            IF NEW.answer IS NOT DISTINCT FROM OLD.answer
               AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
               AND NEW.answer_type IS NOT DISTINCT FROM OLD.answer_type
            THEN
                RETURN NEW;
            END IF;
        END IF;
    END IF;
    PERFORM id
    FROM public.users
    WHERE id = NEW.user_id
    FOR UPDATE;
    IF EXISTS (
        SELECT 1
        FROM public.dharma_user_suspensions
        WHERE user_id = NEW.user_id
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P7501',
            MESSAGE = 'Dharma posting permission suspended';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER dharma_question_suspension_guard
BEFORE INSERT ON public.dharma_questions
FOR EACH ROW
EXECUTE FUNCTION public.enforce_dharma_posting_suspension();
CREATE TRIGGER dharma_answer_suspension_guard
BEFORE INSERT OR UPDATE OF answer, user_id, answer_type
ON public.dharma_answers
FOR EACH ROW
EXECUTE FUNCTION public.enforce_dharma_posting_suspension();
COMMIT;