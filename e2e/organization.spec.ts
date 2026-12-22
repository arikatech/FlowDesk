import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test(
  'company registration, invitations and employee authorization',
  async ({ page, browser, context }) => {
    test.setTimeout(90_000);

    const suffix = randomUUID().slice(0, 8);

    const companyName = `E2E Company ${suffix}`;
    const adminEmail = `admin-${suffix}@flowdesk.example`;
    const employeeEmail = `employee-${suffix}@flowdesk.example`;

    const password = 'FlowDesk-Test-Password-2026!';
    const employeeName = 'Test Employee';
    const roleName = `Employee ${suffix}`;

    // 1. Register a company.

    await page.goto('/register');

    await page.getByLabel('Company name').fill(companyName);
    await page.getByLabel('Your full name').fill('Test Admin');
    await page.getByLabel('Work email').fill(adminEmail);

    await page
      .getByLabel('Password', { exact: true })
      .fill(password);

    await page
      .getByLabel('Confirm password')
      .fill(password);

    await page
      .getByRole('button', { name: 'Create workspace' })
      .click();

    await expect(page).toHaveURL(/\/login$/);

    // 2. Login as administrator.

    await page.getByLabel('Email address').fill(adminEmail);

    await page
      .getByLabel('Password', { exact: true })
      .fill(password);

    await page
      .getByRole('button', { name: 'Sign in', exact: true })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Welcome, Test' }),
    ).toBeVisible();

    // Verify that the server issued HttpOnly cookies.

    const cookies = await context.cookies();

    expect(
      cookies.find(
        (cookie) => cookie.name === 'flowdesk_access',
      )?.httpOnly,
    ).toBe(true);

    expect(
      cookies.find(
        (cookie) => cookie.name === 'flowdesk_refresh',
      )?.httpOnly,
    ).toBe(true);

    // 3. Create a department.

    await page
      .getByRole('link', {
        name: 'Organization',
        exact: true,
      })
      .click();

    await page
      .getByRole('button', {
        name: 'Departments',
        exact: true,
      })
      .click();

    await page
      .getByRole('button', {
        name: /Create department/,
      })
      .click();

    let dialog = page.getByRole('dialog');

    await dialog
      .getByLabel('Department name')
      .fill('Engineering');

    await dialog
      .getByRole('button', { name: 'Save' })
      .click();

    await expect(
      page.getByRole('cell', {
        name: 'Engineering',
        exact: true,
      }),
    ).toBeVisible();

    // 4. Create an unprivileged employee role.

    await page
      .getByRole('button', {
        name: 'Roles',
        exact: true,
      })
      .click();

    await page
      .getByRole('button', { name: /Create role/ })
      .click();

    dialog = page.getByRole('dialog');

    await dialog
      .getByLabel('Role name')
      .fill(roleName);

    await expect(
      dialog.getByLabel('Manage users'),
    ).not.toBeChecked();

    await expect(
      dialog.getByLabel('Manage processes'),
    ).not.toBeChecked();

    await dialog
      .getByRole('button', { name: 'Save' })
      .click();

    await expect(
      page.getByRole('cell', {
        name: roleName,
        exact: true,
      }),
    ).toBeVisible();

    // 5. Invite an employee.

    await page
      .getByRole('button', {
        name: 'Employees',
        exact: true,
      })
      .click();

    await page
      .getByRole('button', { name: /Invite employee/ })
      .click();

    dialog = page.getByRole('dialog');

    await dialog
      .getByLabel('Full name')
      .fill(employeeName);

    await dialog
      .getByLabel('Work email')
      .fill(employeeEmail);

    await dialog
      .getByLabel('Role', { exact: true })
      .selectOption({ label: roleName });

    await dialog
      .getByLabel('Department', { exact: true })
      .selectOption({ label: 'Engineering' });

    await dialog
      .getByRole('button', {
        name: 'Create invitation',
      })
      .click();

    const invitationInput =
      page.getByLabel('Invitation link');

    await expect(invitationInput).toBeVisible();

    const invitationUrl = await invitationInput.inputValue();

    expect(invitationUrl).toContain(
      '/accept-invite#token=',
    );

    await expect(
      page.getByRole('row').filter({
        hasText: employeeEmail,
      }),
    ).toContainText('Invited');

    // 6. Verify automatic session refresh.

    await context.clearCookies({
      name: 'flowdesk_access',
    });

    await page.reload();

    await expect(
      page.getByRole('heading', {
        name: 'Organization',
        exact: true,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole('row').filter({
        hasText: employeeEmail,
      }),
    ).toBeVisible();

    expect(
      (await context.cookies()).find(
        (cookie) => cookie.name === 'flowdesk_access',
      ),
    ).toBeDefined();

    // 7. Open a separate browser session as the employee.

    const employeeContext = await browser.newContext({
      baseURL: 'http://localhost:5173',
    });

    try {
      const employeePage = await employeeContext.newPage();

      await employeePage.goto(invitationUrl);

      await expect(
        employeePage.getByRole('heading', {
          name: 'Join your company',
        }),
      ).toBeVisible();

      // The frontend removes the invitation token from the URL.

      await expect(employeePage).toHaveURL(
        /\/accept-invite$/,
      );

      await employeePage
        .getByLabel('Password', { exact: true })
        .fill(password);

      await employeePage
        .getByLabel('Confirm password')
        .fill(password);

      await employeePage
        .getByRole('button', {
          name: 'Accept invitation',
        })
        .click();

      await expect(employeePage).toHaveURL(/\/login$/);

      // 8. Employee login.

      await employeePage
        .getByLabel('Email address')
        .fill(employeeEmail);

      await employeePage
        .getByLabel('Password', { exact: true })
        .fill(password);

      await employeePage
        .getByRole('button', {
          name: 'Sign in',
          exact: true,
        })
        .click();

      await expect(
        employeePage.getByRole('heading', {
          name: 'Welcome, Test',
        }),
      ).toBeVisible();

      // 9. Frontend authorization.

      await expect(
        employeePage.getByRole('link', {
          name: 'Organization',
          exact: true,
        }),
      ).toHaveCount(0);

      await employeePage.goto('/organization');

      await expect(
        employeePage.getByRole('heading', {
          name: 'Access denied',
        }),
      ).toBeVisible();

      // 10. Backend authorization is independently enforced.

      const status = await employeePage.evaluate(
        async () => {
          const response = await fetch(
            'http://localhost:3000/api/users',
            { credentials: 'include' },
          );

          return response.status;
        },
      );

      expect(status).toBe(403);

      // 11. Administrator verifies account activation.

      await page.reload();

      const employeeRow = page
        .getByRole('row')
        .filter({ hasText: employeeEmail });

      await expect(
        employeeRow.getByText('Active', { exact: true }),
      ).toBeVisible();

      // Deactivate the employee.

      page.once('dialog', (confirmation) =>
        confirmation.accept(),
      );

      await employeeRow
        .getByRole('button', { name: 'Deactivate' })
        .click();

      await expect(
        employeeRow.getByText('Deactivated', {
          exact: true,
        }),
      ).toBeVisible();

      // Their existing session must no longer work.

      await employeePage.goto('/dashboard');

      await expect(employeePage).toHaveURL(/\/login$/);

      // Reactivation.

      await employeeRow
        .getByRole('button', {
          name: 'Activate',
          exact: true,
        })
        .click();

      await expect(
        employeeRow.getByText('Active', { exact: true }),
      ).toBeVisible();
    } finally {
      await employeeContext.close();
    }

    // 12. Administrator logout.

    await page
      .getByRole('button', {
        name: 'Sign out',
        exact: true,
      })
      .click();

    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/organization');

    await expect(page).toHaveURL(/\/login$/);
  },
);