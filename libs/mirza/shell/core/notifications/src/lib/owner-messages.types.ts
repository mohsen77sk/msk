export type StoreStage = 'no_products' | 'no_sale' | 'active' | 'inactive';
export type RuleKey = 'welcome' | 'setup_no_products' | 'setup_no_sale' | 'inactive';
export interface OwnerMessage {
  id: number;
  storeId: number;
  title: string;
  body: string;
  link: string | null;
  source: 'manual' | RuleKey;
  createdAt: string;
  readAt: string | null;
}
export interface MessagePage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface MessageStore {
  id: number;
  name: string;
  createdAt: string;
  productsCount: number;
  salesCount: number;
  lastSale: string | null;
  lastSaleId: number | null;
  pushSubscriptions: number;
  stage: StoreStage;
}
export interface MessageAudience {
  kind: 'selected' | 'stage' | 'all';
  storeIds?: number[];
  stage?: StoreStage;
}
export interface MessageContent {
  title: string;
  body: string;
  link?: string | null;
}
export interface MessageRule extends MessageContent {
  key: RuleKey;
  enabled: boolean;
  delayHours: number;
  maxSends: number;
  minGapDays: number;
  updatedAt: string;
  matchingCount: number;
}
export interface MessageCampaign extends MessageContent {
  id: number;
  createdAt: string;
  audience: MessageAudience & { count: number; ruleKey?: RuleKey };
  delivered: number;
  read: number;
  pushSent: number;
  pushUncertain: number;
}
export const MESSAGE_LINK_PATTERN = /^\/(?:panel(?:\/[a-zA-Z0-9_-]+)*|pos)(?:\?[a-zA-Z0-9_=&-]+)?(?![\s\S])/;
