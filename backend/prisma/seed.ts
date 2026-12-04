import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { hash } from 'bcryptjs';

import type {
  FormSchema,
  RequestAnswers,
  TransitionConditions,
  AuditPayload,
} from '../src/domain/jsonb.types';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is missing');
}

if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1'].includes(
    new URL(connectionString).hostname
  )
) {
  throw new Error('Seed is restricted to local development');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  const password = process.env.FLOWDESK_SEED_PASSWORD;

  if (
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'Provide a seed password of at least 12 characters and at most 72 bytes'
    );
  }

  const passwordHash = await hash(password, 12);

  await prisma.$transaction(async (tx) => {
    if (await tx.company.count()) {
      throw new Error(
        'Seed requires an empty company database'
      );
    }

    const now = new Date();

        const studio = await tx.company.create({
      data: { name: 'StudioX' },
    });

    const tech = await tx.company.create({
      data: { name: 'TechNova' },
    });

    const engineering = await tx.department.create({
      data: {
        companyId: studio.id,
        name: 'Engineering',
      },
    });

    const finance = await tx.department.create({
      data: {
        companyId: studio.id,
        name: 'Finance',
      },
    });

    const techEngineering = await tx.department.create({
      data: {
        companyId: tech.id,
        name: 'Engineering',
      },
    });

    async function createRole(
      companyId: number,
      name: string,
      admin = false
    ) {
      return tx.role.create({
        data: {
          companyId,
          name,
          canManageProcesses: admin,
          canManageUsers: admin,
        },
      });
    }

    const adminRole = await createRole(
      studio.id, 'Administrator', true
    );

    const employeeRole = await createRole(
      studio.id, 'Employee'
    );

    const managerRole = await createRole(
      studio.id, 'Manager'
    );

    const financeRole = await createRole(
      studio.id, 'Finance Officer'
    );

    const techAdminRole = await createRole(
      tech.id, 'Administrator', true
    );

    const techEmployeeRole = await createRole(
      tech.id, 'Employee'
    );

    async function createUser(
      companyId: number,
      roleId: number,
      name: string,
      email: string,
      departmentId: number | null = null
    ) {
      return tx.user.create({
        data: {
          companyId,
          roleId,
          departmentId,
          name,
          email,
          passwordHash,
          isActive: true,
        },
      });
    }

    await createUser(
      studio.id, adminRole.id,
      'Sarah', 'sarah@studiox.example'
    );

    const alex = await createUser(
      studio.id, employeeRole.id,
      'Alex', 'alex@studiox.example',
      engineering.id
    );

    const daniel = await createUser(
      studio.id, managerRole.id,
      'Daniel', 'daniel@studiox.example',
      engineering.id
    );

    const maya = await createUser(
      studio.id, managerRole.id,
      'Maya', 'maya@studiox.example',
      engineering.id
    );

    const emma = await createUser(
      studio.id, financeRole.id,
      'Emma', 'emma@studiox.example',
      finance.id
    );

    await createUser(
      tech.id, techAdminRole.id,
      'John', 'john@technova.example'
    );

    await createUser(
      tech.id, techEmployeeRole.id,
      'Lisa', 'lisa@technova.example',
      techEngineering.id
    );

        const process = await tx.process.create({
      data: {
        companyId: studio.id,
        name: 'Equipment Purchase',
        description: 'Request new workplace equipment',
      },
    });

    const formSchema: FormSchema = {
      fields: [
        {
          key: 'equipment',
          label: 'Equipment name',
          type: 'TEXT',
          required: true,
          validation: { maxLength: 100 },
        },
        {
          key: 'price',
          label: 'Estimated price (EUR)',
          type: 'NUMBER',
          required: true,
          validation: { min: 0 },
        },
        {
          key: 'reason',
          label: 'Reason for purchase',
          type: 'TEXTAREA',
          required: true,
        },
        {
          key: 'urgency',
          label: 'Urgency',
          type: 'SELECT',
          required: false,
          options: ['LOW', 'MEDIUM', 'HIGH'],
        },
      ],
    };

    const version = await tx.processVersion.create({
      data: {
        companyId: studio.id,
        processId: process.id,
        versionNumber: 1,
        status: 'PUBLISHED',
        publishedAt: now,
        visibilityMode: 'RESTRICTED',
        formSchema,
      },
    });

    await tx.processVersion.create({
      data: {
        companyId: studio.id,
        processId: process.id,
        versionNumber: 2,
        status: 'DRAFT',
        formSchema,
      },
    });

    await tx.processRoleVisibility.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        roleId: employeeRole.id,
      },
    });

    await tx.processDepartmentVisibility.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        departmentId: engineering.id,
      },
    });

    const managerStep = await tx.workflowStep.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        stepKey: 'manager_review',
        name: 'Manager review',
        stepType: 'APPROVAL',
        assignmentStrategy: 'REQUESTER_DEPARTMENT',
        assignedRoleId: managerRole.id,
        isStart: true,
        positionX: 300,
        positionY: 0,
      },
    });

    const financeStep = await tx.workflowStep.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        stepKey: 'finance_review',
        name: 'Finance review',
        stepType: 'APPROVAL',
        assignmentStrategy: 'COMPANY',
        assignedRoleId: financeRole.id,
        positionX: 300,
        positionY: 180,
      },
    });

    const approvedStep = await tx.workflowStep.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        stepKey: 'approved',
        name: 'Approved',
        stepType: 'END',
        terminalOutcome: 'APPROVED',
        positionX: 100,
        positionY: 360,
      },
    });

    const rejectedStep = await tx.workflowStep.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        stepKey: 'rejected',
        name: 'Rejected',
        stepType: 'END',
        terminalOutcome: 'REJECTED',
        positionX: 500,
        positionY: 360,
      },
    });
        const expensive: TransitionConditions = [
      {
        fieldKey: 'price',
        operator: 'GT',
        value: 500,
      },
    ];

    const affordable: TransitionConditions = [
      {
        fieldKey: 'price',
        operator: 'LTE',
        value: 500,
      },
    ];

    const transitionBase = {
      companyId: studio.id,
      processVersionId: version.id,
    };

    await tx.transition.createMany({
      data: [
        {
          ...transitionBase,
          sourceStepId: managerStep.id,
          targetStepId: financeStep.id,
          event: 'APPROVE',
          conditions: expensive,
        },
        {
          ...transitionBase,
          sourceStepId: managerStep.id,
          targetStepId: approvedStep.id,
          event: 'APPROVE',
          conditions: affordable,
        },
        {
          ...transitionBase,
          sourceStepId: managerStep.id,
          targetStepId: rejectedStep.id,
          event: 'REJECT',
          conditions: [],
        },
        {
          ...transitionBase,
          sourceStepId: financeStep.id,
          targetStepId: approvedStep.id,
          event: 'APPROVE',
          conditions: [],
        },
        {
          ...transitionBase,
          sourceStepId: financeStep.id,
          targetStepId: rejectedStep.id,
          event: 'REJECT',
          conditions: [],
        },
      ],
    });
        for (const price of [650, 300]) {
      const completed = price <= 500;

      const answers: RequestAnswers = {
        equipment: completed ? 'Keyboard' : 'Monitor',
        price,
        reason: 'Work equipment',
        urgency: completed ? 'LOW' : 'HIGH',
      };

      const request = await tx.request.create({
        data: {
          companyId: studio.id,
          processVersionId: version.id,
          requesterId: alex.id,
          currentStepId: completed
            ? approvedStep.id
            : financeStep.id,
          answers,
          status: completed
            ? 'APPROVED'
            : 'IN_PROGRESS',
          revision: 1,
          submittedAt: now,
          completedAt: completed ? now : null,
        },
      });

      async function audit(
        payload: AuditPayload,
        actorId: number | null = null
      ) {
        return tx.auditEvent.create({
          data: {
            companyId: studio.id,
            requestId: request.id,
            actorId,
            ...payload,
          },
        });
      }

      await audit({
        eventType: 'REQUEST_SUBMITTED',
        metadata: {
          processVersionId: version.id,
        },
      }, alex.id);

      const task = await tx.approvalTask.create({
        data: {
          companyId: studio.id,
          processVersionId: version.id,
          requestId: request.id,
          stepId: managerStep.id,
          assignedAt: now,
        },
      });

      await tx.approvalTaskCandidate.createMany({
        data: [daniel.id, maya.id].map(userId => ({
          companyId: studio.id,
          taskId: task.id,
          userId,
        })),
      });

      await audit({
        eventType: 'TASK_ASSIGNED',
        metadata: {
          taskId: task.id,
          candidateIds: [daniel.id, maya.id],
          stepKey: managerStep.stepKey,
        },
      });

      await tx.approvalTask.update({
        where: { id: task.id },
        data: {
          status: 'APPROVED',
          decidedById: daniel.id,
          decidedAt: now,
          comment: 'Purchase justified',
        },
      });

      await audit({
        eventType: 'TASK_APPROVED',
        metadata: {
          taskId: task.id,
          stepKey: managerStep.stepKey,
          comment: 'Purchase justified',
        },
      }, daniel.id);

      await audit({
        eventType: 'WORKFLOW_TRANSITION',
        metadata: {
          from: managerStep.stepKey,
          to: completed
            ? approvedStep.stepKey
            : financeStep.stepKey,
          trigger: 'APPROVE',
          conditionResult: true,
        },
      });

      if (!completed) {
        const financeTask = await tx.approvalTask.create({
          data: {
            companyId: studio.id,
            processVersionId: version.id,
            requestId: request.id,
            stepId: financeStep.id,
            assignedAt: now,
          },
        });

        await tx.approvalTaskCandidate.create({
          data: {
            companyId: studio.id,
            taskId: financeTask.id,
            userId: emma.id,
          },
        });

        await audit({
          eventType: 'TASK_ASSIGNED',
          metadata: {
            taskId: financeTask.id,
            candidateIds: [emma.id],
            stepKey: financeStep.stepKey,
          },
        });
      } else {
        await audit({
          eventType: 'REQUEST_COMPLETED',
          metadata: {
            outcome: 'APPROVED',
          },
        });
      }

      const notification = await tx.notification.create({
        data: {
          companyId: studio.id,
          requestId: request.id,
          userId: completed ? alex.id : emma.id,
          message: completed
            ? 'Your equipment request was approved'
            : 'Equipment request requires finance approval',
        },
      });

      await tx.emailDelivery.create({
        data: {
          companyId: studio.id,
          notificationId: notification.id,
        },
      });
    }

    await tx.request.create({
      data: {
        companyId: studio.id,
        processVersionId: version.id,
        requesterId: alex.id,
        answers: {
          equipment: 'Laptop',
        },
        status: 'DRAFT',
      },
    });
  }, { timeout: 30000 });

  console.log('FlowDesk database seeded successfully');
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });