import type {
  AnalysisResponse,
  Demo,
  JD,
  JDCreate,
  Modules,
  Pair,
  Resume,
  WorkflowResult,
} from './contracts';

import { createRequest, type ApiOptions } from './transport';
export { ApiError, type RequestOptions, type ApiResponse } from './transport';

export function createApi(options: ApiOptions = {}) {
  const request = createRequest(options);
  return {
    request,
    modules: () => request<Modules>('/api/v1/modules'),
    demo: () => request<Demo>('/demo/sample.json'),
    createResume: (rawText: string) =>
      request<Resume>('/api/v1/resumes/parse', { method: 'POST', body: { raw_text: rawText } }),
    createJob: (body: JDCreate) => request<JD>('/api/v1/jobs', { method: 'POST', body }),
    workflow: (body: Pair) => request<WorkflowResult>('/api/v1/workflow', { method: 'POST', body }),
    analytics: () => request<AnalysisResponse>('/api/v1/analytics'),
  };
}
export type Api = ReturnType<typeof createApi>;
