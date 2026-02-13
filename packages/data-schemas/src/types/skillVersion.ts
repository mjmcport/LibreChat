import { Document, Types } from 'mongoose';

export type SkillEvaluationStatus = 'pending' | 'pass' | 'fail' | 'error';

export interface ISkillEvaluationFinding {
  code: string;
  severity: 'low' | 'med' | 'high';
  message: string;
}

export interface ISkillEvaluation {
  status: SkillEvaluationStatus;
  score?: number;
  findings?: ISkillEvaluationFinding[];
  evaluatorName?: string;
  evaluatorModel?: string;
  runId?: string;
  completedAt?: Date;
}

export interface ISkillVersion extends Document {
  skillId: Types.ObjectId;
  version: string;
  digest: string;
  frontmatter?: Record<string, unknown>;
  body: string;
  compatibility?: Record<string, unknown>;
  invocation?: {
    userInvocable?: boolean;
    modelInvocable?: boolean;
  };
  estimatedTokens?: number;
  evaluation?: ISkillEvaluation;
  publishedAt?: Date;
}
