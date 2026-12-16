/** 云端 UI 偏好契约：V1 仅预留，禁止前端发起请求。 */

export interface UiPrefResponse {
  themeColor: string;
  themeScope: 'global';
  themeId: 'system' | 'cream' | 'mint' | 'custom';
  updatedByRole: 'teacher' | 'principal' | 'sysAdmin';
  updatedAt: string;
}

export interface UiPrefRequest {
  themeColor: string;
  themeScope: 'global';
  themeId: UiPrefResponse['themeId'];
}

/** 埋点事件契约，只有非隐私字段 */
export interface TrackEvent {
  name: 'theme_color_changed' | 'stamp_feedback_toggled';
  props: {
    source?: string;
    role?: string;
    color?: string;
    enabled?: boolean;
    ts: number;
  };
}
