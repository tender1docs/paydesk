import { api } from '@/config/api';

/** A stored document as the API returns it: its id and its opaque JSON payload. */
export interface WorkdeskDoc { id: string; data: Record<string, unknown>; }

export interface WorkdeskData {
  items: WorkdeskDoc[];
  logs: WorkdeskDoc[];
  settings: Record<string, unknown> | null;
}

type Col = 'items' | 'logs';

/** Thin REST client for the desk. All the money logic runs in the browser; this just loads and
 *  persists the JSON documents (schedule items, register logs, settings) the API stores per org. */
export const WorkdeskApi = {
  load: () => api.get<WorkdeskData>('/workdesk/data'),

  add: (col: Col, data: Record<string, unknown>) =>
    api.post<WorkdeskDoc>(`/workdesk/${col}`, { data }),

  set: (col: Col, id: string, data: Record<string, unknown>) =>
    api.put<WorkdeskDoc>(`/workdesk/${col}/${id}`, { data }),

  remove: (col: Col, id: string) => api.del<void>(`/workdesk/${col}/${id}`),

  saveSettings: (data: Record<string, unknown>) =>
    api.put<Record<string, unknown>>('/workdesk/settings', { data }),
};
