BEGIN;

-- Initialize a temporary session schema.
CREATE TEMP TABLE integrity_test_session (
    id integer
);

CREATE FUNCTION pg_temp.expect_failure(
    test_name text,
    statement text,
    expected_state text
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    BEGIN
        EXECUTE statement;

    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE <> expected_state THEN
            RAISE;
        END IF;

        RAISE NOTICE 'PASS: %', test_name;
        RETURN;
    END;

    RAISE EXCEPTION
        'FAIL: % unexpectedly succeeded',
        test_name;
END;
$$;

DO $$
DECLARE
    c1 integer;
    c2 integer;
    r1 integer;
    r2 integer;
    d2 integer;
    u1 integer;
    u2 integer;
    outsider integer;
    p1 integer;
    v1 integer;
    v2 integer;
    s1 integer;
    s2 integer;
    s_other integer;
    req integer;
    task1 integer;

    suffix text := txid_current()::text;
BEGIN
    INSERT INTO companies (name)
    VALUES ('Integrity Test A')
    RETURNING id INTO c1;

    INSERT INTO companies (name)
    VALUES ('Integrity Test B')
    RETURNING id INTO c2;

    INSERT INTO roles (company_id, name)
    VALUES (c1, 'Employee')
    RETURNING id INTO r1;

    INSERT INTO roles (company_id, name)
    VALUES (c2, 'Employee')
    RETURNING id INTO r2;

    INSERT INTO departments (company_id, name)
    VALUES (c2, 'Engineering')
    RETURNING id INTO d2;

    INSERT INTO users (company_id, role_id, name, email)
    VALUES (
        c1, r1, 'Test User A',
        'test-a-' || suffix || '@example.test'
    )
    RETURNING id INTO u1;

    INSERT INTO users (company_id, role_id, name, email)
    VALUES (
        c2, r2, 'Test User B',
        'test-b-' || suffix || '@example.test'
    )
    RETURNING id INTO u2;

    INSERT INTO users (company_id, role_id, name, email)
    VALUES (
        c1, r1, 'Non-candidate',
        'outsider-' || suffix || '@example.test'
    )
    RETURNING id INTO outsider;

    INSERT INTO processes (company_id, name)
    VALUES (c1, 'Integrity Process')
    RETURNING id INTO p1;

    INSERT INTO process_versions (
        company_id, process_id, version_number,
        status, published_at
    )
    VALUES (c1, p1, 1, 'PUBLISHED', now())
    RETURNING id INTO v1;

    INSERT INTO process_versions (
        company_id, process_id, version_number
    )
    VALUES (c1, p1, 2)
    RETURNING id INTO v2;

    INSERT INTO workflow_steps (
        company_id, process_version_id, step_key,
        name, step_type, assignment_strategy,
        assigned_role_id, is_start
    )
    VALUES (
        c1, v1, 'start', 'Start',
        'APPROVAL', 'COMPANY', r1, true
    )
    RETURNING id INTO s1;

    INSERT INTO workflow_steps (
        company_id, process_version_id, step_key,
        name, step_type, assignment_strategy,
        assigned_role_id
    )
    VALUES (
        c1, v1, 'second', 'Second',
        'APPROVAL', 'COMPANY', r1
    )
    RETURNING id INTO s2;

    INSERT INTO workflow_steps (
        company_id, process_version_id, step_key,
        name, step_type, assignment_strategy,
        assigned_role_id
    )
    VALUES (
        c1, v2, 'other', 'Other',
        'APPROVAL', 'COMPANY', r1
    )
    RETURNING id INTO s_other;

    INSERT INTO requests (
        company_id, process_version_id,
        requester_id, current_step_id, status,
        submitted_at, updated_at
    )
    VALUES (
        c1, v1, u1, s1, 'IN_PROGRESS',
        now(), now()
    )
    RETURNING id INTO req;

    INSERT INTO approval_tasks (
        company_id, process_version_id,
        request_id, step_id
    )
    VALUES (c1, v1, req, s1)
    RETURNING id INTO task1;

    INSERT INTO approval_task_candidates (
        company_id, task_id, user_id
    )
    VALUES (c1, task1, u1);

    RAISE NOTICE 'PASS: Valid fixture creation';

        PERFORM pg_temp.expect_failure(
        'Cross-company role',
        format(
            'UPDATE users SET role_id = %s WHERE id = %s',
            r2, u1
        ),
        '23503'
    );

    PERFORM pg_temp.expect_failure(
        'Cross-company department',
        format(
            'UPDATE users SET department_id = %s WHERE id = %s',
            d2, u1
        ),
        '23503'
    );

    PERFORM pg_temp.expect_failure(
        'Cross-company task candidate',
        format(
            'INSERT INTO approval_task_candidates
             (company_id, task_id, user_id)
             VALUES (%s, %s, %s)',
            c1, task1, u2
        ),
        '23503'
    );

    PERFORM pg_temp.expect_failure(
        'Duplicate role within company',
        format(
            'INSERT INTO roles (company_id, name)
             VALUES (%s, %L)',
            c1, 'Employee'
        ),
        '23505'
    );

        PERFORM pg_temp.expect_failure(
        'Second published version',
        format(
            'UPDATE process_versions
             SET status = %L, published_at = now()
             WHERE id = %s',
            'PUBLISHED', v2
        ),
        '23505'
    );

    PERFORM pg_temp.expect_failure(
        'Second starting step',
        format(
            'UPDATE workflow_steps
             SET is_start = true WHERE id = %s',
            s2
        ),
        '23505'
    );

    PERFORM pg_temp.expect_failure(
        'Cross-version transition',
        format(
            'INSERT INTO transitions
             (company_id, process_version_id,
              source_step_id, target_step_id, event)
             VALUES (%s, %s, %s, %s, %L)',
            c1, v1, s1, s_other, 'APPROVE'
        ),
        '23503'
    );

    PERFORM pg_temp.expect_failure(
        'Workflow self-loop',
        format(
            'INSERT INTO transitions
             (company_id, process_version_id,
              source_step_id, target_step_id, event)
             VALUES (%s, %s, %s, %s, %L)',
            c1, v1, s1, s1, 'APPROVE'
        ),
        '23514'
    );

    PERFORM pg_temp.expect_failure(
        'Invalid approval assignment',
        format(
            'UPDATE workflow_steps
             SET assigned_role_id = NULL
             WHERE id = %s',
            s1
        ),
        '23514'
    );

        PERFORM pg_temp.expect_failure(
        'Second pending task',
        format(
            'INSERT INTO approval_tasks
             (company_id, process_version_id,
              request_id, step_id)
             VALUES (%s, %s, %s, %s)',
            c1, v1, req, s2
        ),
        '23505'
    );

    PERFORM pg_temp.expect_failure(
        'Completed request without timestamp',
        format(
            'UPDATE requests
             SET status = %L WHERE id = %s',
            'APPROVED', req
        ),
        '23514'
    );

    PERFORM pg_temp.expect_failure(
        'Decision by non-candidate',
        format(
            'UPDATE approval_tasks
             SET status = %L,
                 decided_by_id = %s,
                 decided_at = now()
             WHERE id = %s',
            'APPROVED', outsider, task1
        ),
        '23503'
    );

    PERFORM pg_temp.expect_failure(
        'Rejection without a reason',
        format(
            'UPDATE approval_tasks
             SET status = %L,
                 decided_by_id = %s,
                 decided_at = now()
             WHERE id = %s',
            'REJECTED', u1, task1
        ),
        '23514'
    );

        PERFORM pg_temp.expect_failure(
        'Invalid form schema',
        format(
            'UPDATE process_versions
             SET form_schema = %L::jsonb
             WHERE id = %s',
            '{}', v1
        ),
        '23514'
    );

    PERFORM pg_temp.expect_failure(
        'Invalid request answers',
        format(
            'UPDATE requests
             SET answers = %L::jsonb
             WHERE id = %s',
            '[]', req
        ),
        '23514'
    );

    PERFORM pg_temp.expect_failure(
        'Non-normalized email',
        format(
            'UPDATE users SET email = %L
             WHERE id = %s',
            'UPPER@example.test', u1
        ),
        '23514'
    );

    PERFORM pg_temp.expect_failure(
        'Active account without password',
        format(
            'UPDATE users SET is_active = true
             WHERE id = %s',
            u1
        ),
        '23514'
    );

    PERFORM pg_temp.expect_failure(
        'Delete referenced role',
        format(
            'DELETE FROM roles WHERE id = %s',
            r1
        ),
        '23503'
    );

    -- Positive test: a structurally valid candidate decision.
    UPDATE approval_tasks
    SET status = 'APPROVED',
        decided_by_id = u1,
        decided_at = now()
    WHERE id = task1;

    RAISE NOTICE 'PASS: Valid candidate decision';

    RAISE NOTICE 'ALL DATABASE INTEGRITY TESTS PASSED';
END;
$$;

ROLLBACK;