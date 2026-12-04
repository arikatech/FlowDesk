export type FieldType =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'DATE'
  | 'SELECT'
  | 'CHECKBOX';

type BaseField = {
  key: string;
  label: string;
  required: boolean;
};

export type TextField = BaseField & {
  type: 'TEXT' | 'TEXTAREA';
  validation?: {
    minLength?: number;
    maxLength?: number;
  };
};

export type NumberField = BaseField & {
  type: 'NUMBER';
  validation?: {
    min?: number;
    max?: number;
  };
};

export type DateField = BaseField & {
  type: 'DATE';
  validation?: {
    min?: string;
    max?: string;
  };
};

export type SelectField = BaseField & {
  type: 'SELECT';
  options: string[];
};

export type CheckboxField = BaseField & {
  type: 'CHECKBOX';
};

export type FormField =
  | TextField
  | NumberField
  | DateField
  | SelectField
  | CheckboxField;

export type FormSchema = {
  fields: FormField[];
};

export type FieldValue =
  | string
  | number
  | boolean;

export type EqualityOperator =
  | 'EQ'
  | 'NEQ';

export type ComparisonOperator =
  | 'GT'
  | 'GTE'
  | 'LT'
  | 'LTE';

export type Condition =
  | {
      fieldKey: string;
      operator: EqualityOperator;
      value: FieldValue;
    }
  | {
      fieldKey: string;
      operator: ComparisonOperator;
      value: number | string;
    };

export type TransitionConditions = Condition[];

export type RequestAnswers = Record<string, FieldValue>;

export type AuditMetadata = {
  REQUEST_SUBMITTED: {
    processVersionId: number;
  };

  TASK_ASSIGNED: {
    taskId: number;
    candidateIds: number[];
    stepKey: string;
  };

  TASK_APPROVED: {
    taskId: number;
    stepKey: string;
    comment?: string;
  };

  TASK_REJECTED: {
    taskId: number;
    stepKey: string;
    comment: string;
  };

  WORKFLOW_TRANSITION: {
    from: string;
    to: string;
    trigger: 'APPROVE' | 'REJECT';
    conditionResult: boolean;
  };

  REQUEST_COMPLETED: {
    outcome: 'APPROVED' | 'REJECTED';
  };
};

export type AuditEventType = keyof AuditMetadata;

export type AuditPayload = {
  [K in AuditEventType]: {
    eventType: K;
    metadata: AuditMetadata[K];
  };
}[AuditEventType];