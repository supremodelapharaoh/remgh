-- Change the EXISTING due-reminder pg_cron job to hourly.
-- This updates the matching job in place; it does not create a second scheduler.
-- If the existing job cannot be identified unambiguously, abort without changing anything.

DO $$
DECLARE
  matching_jobs integer;
  target_job_id bigint;
  updated_jobs integer;
BEGIN
  SELECT COUNT(*), MIN(jobid)
    INTO matching_jobs, target_job_id
  FROM cron.job
  WHERE jobname ILIKE '%send%due%reminder%'
     OR command ILIKE '%send-reminder%';

  IF matching_jobs <> 1 THEN
    RAISE EXCEPTION
      'Expected exactly one existing send-due-reminders cron job, found %. No schedule was changed. Inspect cron.job and update this migration to use the exact job name.',
      matching_jobs;
  END IF;

  UPDATE cron.job
     SET schedule = '0 * * * *'
   WHERE jobid = target_job_id;

  GET DIAGNOSTICS updated_jobs = ROW_COUNT;

  IF updated_jobs <> 1 THEN
    RAISE EXCEPTION
      'Expected to update one existing reminder cron job, updated %. No additional scheduler was created.',
      updated_jobs;
  END IF;
END
$$;
