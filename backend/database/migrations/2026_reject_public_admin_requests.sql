USE smirs;

UPDATE access_requests
SET status = 'rejected', password_hash = NULL, resolved_at = NOW()
WHERE requested_role = 'administrator' AND status = 'pending';
