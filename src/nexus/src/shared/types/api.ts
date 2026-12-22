// API Types for authentication and user services

export interface LoginRequest {
  userName: string;
  password: string;
}

export interface CheckEmailRequest {
  email: string;
}

export interface AuthMethods {
  password: boolean;
  google: boolean;
  github: boolean;
  linkedin: boolean;
  microsoft: boolean;
  twitter: boolean;
  facebook: boolean;
  apple: boolean;
}

export interface CheckEmailResponse {
  success: true;
  exists: boolean;
  authMethods?: AuthMethods;
}

export interface LoginResponse {
  _id: string;
  token: string;
  email: string;
  firstName: string;
  lastName: string;
  userName: string;
  privilege: string;
  organization: string;
  long_organization: string;
  profilePicture: string;
  country: string;
  phoneNumber: string | null;
  interests: string[];
  interestsDescription: string | null;
  verified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  rateLimit: unknown;
  lastLogin: string;
  expiresAt: string;
  authMethods?: AuthMethods;
}

// Roles and Permissions Types for Admin Management
export interface RolePermission {
  _id: string;
  permission: string;
  description?: string;
  network?: {
    _id: string;
    net_name: string;
    net_status: string;
    net_email: string;
    net_phoneNumber: number;
    net_category: string;
    net_description: string;
    net_website: string;
    net_acronym: string;
    net_profile_picture: string;
    net_children: string[];
    net_users: string[];
    net_departments: string[];
    net_permissions: string[];
    net_roles: string[];
    net_groups: string[];
  };
}

export interface RoleGroupInfo {
  _id: string;
  grp_status: string;
  grp_title: string;
  grp_description: string;
  grp_manager: string;
  grp_manager_username: string;
  grp_manager_firstname: string;
  grp_manager_lastname: string;
  createdAt: string;
  updatedAt: string;
  __v: number;
  grp_profile_picture: string;
  grp_image: string;
  organization_slug: string;
  grp_country: string;
  grp_industry: string;
  grp_timezone: string;
  grp_website: string;
  theme: {
    primaryColor: string;
    mode: string;
    interfaceStyle: string;
    contentLayout: string;
  };
}

export interface RoleDetails {
  _id: string;
  role_status: string;
  role_code: string;
  role_name: string;
  role_description?: string;
  createdAt: string;
  updatedAt: string;
  role_permissions: RolePermission[];
  user_count: number;
  group: RoleGroupInfo;
}

// API Response types for Roles and Permissions
export interface GetRolesResponse {
  success: boolean;
  message: string;
  roles: RoleDetails[];
}

export interface UserRoleSummaryPermission {
  _id: string;
  permission: string;
}

export interface UserRoleSummaryGroup {
  _id: string;
  grp_title: string;
  grp_description?: string;
}

export interface UserRoleSummary {
  _id: string;
  role_status: string;
  role_permissions: UserRoleSummaryPermission[];
  role_name: string;
  user_count: number;
  group: UserRoleSummaryGroup;
}

export interface GetRolesSummaryResponse {
  success: boolean;
  message: string;
  meta: {
    total: number;
    skip: number;
    limit: number;
    page: number;
    pages: number;
  };
  roles: UserRoleSummary[];
}

export interface UpdateUserRoleResponse {
  success: boolean;
  message: string;
}

export interface GetRoleByIdResponse {
  success: boolean;
  message: string;
  role?: RoleDetails; // Single role (optional for backward compatibility)
  roles?: RoleDetails[]; // Array format (actual response)
}

export interface GetPermissionsResponse {
  success: boolean;
  message: string;
  permissions: RolePermission[];
}

export interface CreateRoleRequest {
  role_name: string;
  role_code?: string;
  network_id?: string;
  group_id?: string;
  role_description?: string;
}

export interface CreateRoleResponse {
  success: boolean;
  message: string;
  role: RoleDetails;
}

export interface UpdateRolePermissionsRequest {
  permission_ids: string[];
}

export interface UpdateRolePermissionsResponse {
  success: boolean;
  message: string;
  role: RoleDetails;
}

export interface UpdateRoleDataRequest {
  role_name?: string;
  role_status?: 'ACTIVE' | 'INACTIVE';
  role_code?: string;
}

export interface UpdateRoleDataResponse {
  success: boolean;
  message: string;
  role: RoleDetails;
}

// Role assignment related types
export interface GetUsersByRoleResponse {
  success: boolean;
  message: string;
  users: User[];
}

export interface AssignUsersToRoleRequest {
  user_ids: string[];
}

export interface AssignUsersToRoleResponse {
  success: boolean;
  message: string;
}

export interface UnassignUsersFromRoleRequest {
  user_ids: string[];
}

export interface UnassignUsersFromRoleResponse {
  success: boolean;
  message: string;
}

export interface RegisterRequest {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  category: 'individual' | 'organisation';
}

export interface RegisterResponse {
  success: true;
  message: string;
  user: {
    firstName: string;
    lastName: string;
    email: string;
    verified: boolean;
  };
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponse {
  success: true;
  message: string;
}

export interface ResetPasswordRequest {
  password: string;
  resetPasswordToken: string;
}

export interface ResetPasswordResponse {
  success: true;
  message: string;
  user: Record<string, unknown>;
}

export interface SetPasswordRequest {
  password: string;
  confirmPassword: string;
}

export interface SetPasswordResponse {
  success: boolean;
  message: string;
}

export interface MaintenanceItem {
  _id: string;
  product: string;
  isActive: boolean;
  message: string;
  startDate: string;
  endDate: string;
}

export interface MaintenanceResponse {
  success: boolean;
  message: string;
  maintenance: MaintenanceItem[];
}

export interface UserDetailsResponse {
  success: true;
  message: string;
  users: User[];
}

export interface GetUsersResponse {
  success: true;
  message: string;
  users: User[];
}

export interface User {
  _id: string;
  firstName: string;
  lastName: string;
  lastLogin: string;
  timezone: string;
  isActive: boolean;
  loginCount: number;
  userName: string;
  email: string;
  verified: boolean;
  analyticsVersion: number;
  country: string;
  privilege: string | null;
  website: string;
  category: string;
  organization: string;
  long_organization: string;
  rateLimit: unknown;
  jobTitle: string;
  description: string;
  profilePicture: string;
  phoneNumber: string | null;
  interests: string | null;
  interestsDescription: string | null;
  updatedAt: string;
  groups: Group[];
  createdAt: string;
  my_networks: unknown[];
  my_groups: MyGroup[];
  networks: Network[];
  clients: Client[];
  permissions: RolePermission[];
  authMethods?: AuthMethods;
}

export interface Network {
  net_name: string;
  _id: string;
  role: Role;
  userType: string;
}

export interface Role {
  _id: string;
  role_name: string;
  role_permissions: RolePermission[];
}

export interface RolePermission {
  _id: string;
  permission: string;
}

export interface Client {
  _id: string;
  isActive: boolean;
  ip_addresses: string[];
  name: string;
  requireClientSecret: boolean;
  enforce_origin?: boolean;
  allowed_origins?: string[];
  client_secret: string;
  user: {
    firstName: string;
    lastName: string;
    email: string;
    loginCount: number;
    preferredTokenStrategy?: string;
    phoneNumber?: number;
    theme?: {
      primaryColor: string;
      mode: string;
      interfaceStyle: string;
      contentLayout: string;
    };
  };
  access_token?: ClientAccessToken;
  activationRequest?: {
    status?: 'pending' | 'approved' | 'declined' | string;
    requestedAt?: string;
    requestCount?: number;
    declineReason?: string;
  } | null;
}

export interface FeedbackSubmissionMetadata extends Record<string, unknown> {
  page?: string;
  browser?: string;
  appVersion?: string;
  screenResolution?: string;
}

export interface FeedbackReply {
  message: string;
  adminEmail: string;
  sentAt: string;
}

export interface FeedbackAssignedUser {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface FeedbackWatcher {
  email: string;
  name: string;
  addedAt: string;
}

export interface FeedbackSubmission {
  _id: string;
  category: string;
  platform: string;
  status: string;
  email: string;
  subject: string;
  message: string;
  rating: number;
  app?: string;
  screenshot_url?: string;
  metadata?: FeedbackSubmissionMetadata;
  tenant?: string;
  actionable?: boolean;
  /** Older submissions omit this field and should be treated as consented. */
  contact_consent?: boolean;
  adminNotes?: string | null;
  replies?: FeedbackReply[];
  assignedTo?: FeedbackAssignedUser | null;
  assignedAt?: string | null;
  assignedBy?: FeedbackAssignedUser | null;
  watchers?: FeedbackWatcher[];
  reminderSentAt?: string | null;
  reminderCount?: number;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

export interface FeedbackSubmissionsMeta {
  total: number;
  skip: number;
  limit: number;
  page: number;
  pages: number;
}

export interface FeedbackStaffMember {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  userName: string;
}

export interface GetFeedbackStaffResponse {
  success: boolean;
  message: string;
  staff: FeedbackStaffMember[];
}

export interface GetFeedbackSubmissionsResponse {
  success: boolean;
  message: string;
  feedbacks: FeedbackSubmission[];
  meta: FeedbackSubmissionsMeta;
}

export interface GetFeedbackSubmissionResponse {
  success: boolean;
  message: string;
  feedback: FeedbackSubmission;
}

export interface FeedbackStatsSummary {
  total?: number;
  actionable?: number;
  pending?: number;
  reviewed?: number;
  resolved?: number;
  archived?: number;
  open?: number;
  open_actionable?: number;
  unassigned_open?: number;
  stale_actionable?: number;
  stale_threshold_days?: number;
  new_last_7_days?: number;
  replied?: number;
  resolution_rate?: number | null;
  reply_rate?: number | null;
}

export interface PageSatisfactionDailyPoint {
  day: string;
  submissions?: number;
  rated_count?: number;
  average_rating?: number | null;
  satisfaction_rate?: number | null;
}

export interface PageSatisfactionRanking {
  page?: string;
  app?: string;
  platform?: string;
  submissions?: number;
  rated_count?: number;
  average_rating?: number | null;
  satisfaction_rate?: number | null;
}

export interface PageSatisfactionStats {
  submissions?: number;
  rated_count?: number;
  average_rating?: number | null;
  satisfaction_rate?: number | null;
  lowest_rated_pages?: PageSatisfactionRanking[];
  by_app?: PageSatisfactionRanking[];
  daily?: PageSatisfactionDailyPoint[];
}

export interface FeedbackStatsData {
  feedback: FeedbackStatsSummary;
  page_satisfaction?: PageSatisfactionStats;
}

/** The staging API has used both documented envelope shapes. */
export interface FeedbackStatsResponse {
  success: boolean;
  message?: string;
  feedback_stats?: FeedbackStatsData;
  data?: FeedbackStatsData;
}

export interface SubmitFeedbackRequest {
  email: string;
  subject: string;
  message: string;
  rating: number;
  category: string;
  app?: string;
  platform: string;
  contact_consent?: boolean;
  screenshot_url?: string;
  metadata?: FeedbackSubmissionMetadata;
}

export interface SubmitFeedbackResponse {
  success: boolean;
  message: string;
  feedback?: FeedbackSubmission;
}

export interface UpdateFeedbackStatusRequest {
  status: string;
}

export interface UpdateFeedbackStatusResponse {
  success: boolean;
  message: string;
  feedback: FeedbackSubmission;
}

export interface ReplyToFeedbackRequest {
  message: string;
}

export interface ReplyToFeedbackResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    replies: FeedbackReply[];
  };
}

export interface UpdateAdminNotesRequest {
  adminNotes: string;
}

export interface UpdateAdminNotesResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    adminNotes: string;
  };
}

export interface BulkStatusUpdateRequest {
  feedback_ids: string[];
  status: string;
}

export interface BulkStatusUpdateResponse {
  success: boolean;
  message: string;
  data: {
    succeeded: Array<{ _id: string; status: string }>;
    failed: Array<{ _id: string; reason: string }>;
    summary: {
      total: number;
      succeeded: number;
      failed: number;
    };
  };
}

export interface AssignFeedbackRequest {
  userId: string | null;
}

export interface AssignFeedbackResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    assignedTo: FeedbackAssignedUser | null;
    assignedAt: string | null;
    assignedBy: FeedbackAssignedUser | null;
  };
}

export interface AddWatcherRequest {
  email: string;
  name?: string;
}

export interface AddWatcherResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    watchers: FeedbackWatcher[];
  };
}

export interface RemoveWatcherResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    watchers: FeedbackWatcher[];
  };
}

export interface FeedbackWebhook {
  _id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface RegisterWebhookRequest {
  name: string;
  url: string;
  events: string[];
  secret: string;
  active?: boolean;
}

export interface RegisterWebhookResponse {
  success: boolean;
  message: string;
  data: Omit<FeedbackWebhook, 'updatedAt'>;
}

export interface GetWebhooksResponse {
  success: boolean;
  message: string;
  webhooks: FeedbackWebhook[];
  total: number;
}

export interface UpdateWebhookRequest {
  name?: string;
  url?: string;
  events?: string[];
  active?: boolean;
}

export interface UpdateWebhookResponse {
  success: boolean;
  message: string;
  data: FeedbackWebhook;
}

export interface DeleteWebhookResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    name: string;
  };
}

export interface SurveyQuestion {
  id: string;
  question: string;
  type: string;
  options: string[];
  isRequired: boolean;
  placeholder?: string;
  minValue?: number;
  maxValue?: number;
}

export interface SurveyQuestionInput {
  id?: string;
  question: string;
  type: string;
  options?: string[];
  isRequired: boolean;
  placeholder?: string;
  minValue?: number;
  maxValue?: number;
}

export interface SurveyTriggerConditions extends Record<string, unknown> {
  threshold?: number;
  duration?: number;
}

export interface SurveyTrigger {
  type: string;
  conditions?: SurveyTriggerConditions;
}

export interface Survey {
  _id: string;
  timeToComplete: number;
  isActive: boolean;
  title: string;
  description: string;
  questions: SurveyQuestion[];
  trigger?: SurveyTrigger | null;
  expiresAt?: string | null;
  updatedAt: string;
  createdAt: string;
  questionCount?: number;
  requiredQuestionCount?: number;
  isExpired?: boolean;
  surveyStatus?: string;
}

export interface CreateSurveyRequest {
  title: string;
  description?: string;
  questions: SurveyQuestionInput[];
  trigger?: SurveyTrigger;
  timeToComplete?: number;
  isActive?: boolean;
  expiresAt?: string;
}

export interface UpdateSurveyRequest {
  title?: string;
  description?: string;
  isActive?: boolean;
  questions?: SurveyQuestionInput[];
  timeToComplete?: number;
  trigger?: SurveyTrigger;
  expiresAt?: string;
}

export interface SurveyAnswer {
  questionId: string;
  answer: string | number | boolean | string[] | number[] | null;
  answeredAt: string;
}

export interface SurveyResponseUser {
  _id: string;
  consent?: {
    analytics?: boolean;
  };
  preferredTokenStrategy?: string;
  subscriptionStatus?: string;
  automaticRenewal?: boolean;
  interests?: string[];
  cohorts?: string[];
  email?: string;
  firstName?: string;
  lastName?: string;
  theme?: {
    primaryColor?: string;
    mode?: string;
    interfaceStyle?: string;
    contentLayout?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface SurveyResponseSummary {
  _id: string;
  timeToComplete?: number;
  isActive?: boolean;
  title?: string;
  description?: string;
  expiresAt?: string | null;
  createdAt?: string;
}

export interface SurveyResponseItem {
  _id: string;
  isGuest?: boolean;
  status?: string;
  surveyId: string;
  userId?: string;
  deviceId?: string;
  answers: SurveyAnswer[];
  startedAt?: string;
  completedAt?: string | null;
  timeToComplete?: number;
  updatedAt: string;
  createdAt: string;
  survey?: SurveyResponseSummary;
  user?: SurveyResponseUser;
  answerCount?: number;
  completionEfficiency?: number;
  submissionDate?: string;
  hasLocationData?: boolean;
  hasDeviceTracking?: boolean;
}

export interface SurveyStats {
  surveyId: string;
  totalResponses: number;
  completedResponses: number;
  skippedResponses: number;
  averageCompletionTime: number;
  completionRate: number;
  answerDistribution: Record<string, Record<string, number>>;
}

export interface Group {
  grp_title: string;
  organization_slug: string;
  grp_profile_picture: string;
  grp_image?: string; // Optional logo field that may be present in API responses
  grp_status?: string; // Canonical status field for discovered/group documents
  _id: string;
  createdAt: string;
  status: string;
  role: Role;
  userType: string;
}

export interface Permission {
  _id: string;
  permission: string;
}

export interface MyGroup {
  _id: string;
  grp_title: string;
  grp_profile_picture: string;
  grp_country: string;
  grp_image: string;
  grp_industry: string;
  grp_timezone: string;
  grp_website: string;
  organization_slug: string;
  theme: {
    primaryColor: string;
    mode: string;
    interfaceStyle: string;
    contentLayout: string;
  };
}

export interface UserRolesResponse {
  success: true;
  message: string;
  user_roles: {
    user_id: string;
    groups: Array<{
      group_id: string;
      group_name: string;
      role_id: string;
      role_name: string;
      permissions: string[];
    }>;
    networks: Array<{
      network_id: string;
      network_name: string;
      role_id: string;
      role_name: string;
      permissions: string[];
    }>;
  };
}

// Error response types
export interface ApiErrorResponse {
  success: false;
  message: string;
  errors: Array<{
    param: string;
    message: string;
    location: string;
  }> | null;
}

// Union type for all responses
export type ApiResponse<T> = T | ApiErrorResponse;

// User preferences update
export interface UpdatePreferencesRequest {
  user_id: string;
  [key: string]: unknown;
}

export interface UpdatePreferencesResponse {
  success: boolean;
  message: string;
}

// Update user details
export interface UpdateUserDetailsRequest {
  [key: string]: unknown;
}

export interface UpdateUserDetailsResponse {
  success: boolean;
  message: string;
}

// Update password
export interface UpdatePasswordRequest {
  password: string;
  old_password: string;
}

export interface UpdatePasswordResponse {
  success: boolean;
  message: string;
}

// Devices sites summary
export interface SitesSummaryMeta {
  total: number;
  totalResults: number;
  limit: number;
  skip: number;
  page: number;
  totalPages: number;
  detailLevel: string;
  usedCache: boolean;
  nextPage?: string;
  previousPage?: string;
}

export interface SitesSummaryResponse {
  success: boolean;
  message: string;
  meta: SitesSummaryMeta;
  sites: Record<string, unknown>[];
}

export interface SitesSummaryParams {
  skip?: number;
  limit?: number;
  tenant?: string;
  detailLevel?: string;
  search?: string;
  country?: string;
}

// Cohort-based API types
export interface CohortSitesRequest {
  cohort_ids: string[];
}

export interface CohortSitesParams {
  search?: string;
  skip?: number;
  limit?: number;
  category?: string;
}

export interface CohortSitesMeta {
  total: number;
  limit: number;
  skip: number;
  page: number;
  totalPages: number;
  nextPage?: string;
}

export interface CohortSitesResponse {
  success: boolean;
  message: string;
  meta: CohortSitesMeta;
  cache_generated_at?: string;
  sites: Record<string, unknown>[];
}

export interface CohortDevicesRequest {
  cohort_ids: string[];
}

export interface CohortDevicesParams {
  search?: string;
  skip?: number;
  limit?: number;
  category?: string;
  status?: string;
}

export interface CohortDevicesMeta {
  total: number;
  limit: number;
  skip: number;
  page: number;
  totalPages: number;
}

export interface CohortDevicesResponse {
  success: boolean;
  message: string;
  meta: CohortDevicesMeta;
  cache_generated_at?: string;
  devices: Record<string, unknown>[];
}

export interface GroupCohortsResponse {
  success: boolean;
  message: string;
  data: string[];
}

export interface CohortDevice {
  _id: string;
  name: string;
  long_name: string;
  description: string;
  device_number: number;
  isActive: boolean;
  isOnline: boolean;
  rawOnlineStatus: boolean;
  lastRawData: string;
  lastActive: string;
  status: string;
  network: string;
  createdAt: string;
}

export interface Cohort {
  _id: string;
  groups: string[];
  visibility: boolean;
  cohort_tags: string[];
  cohort_codes: string[];
  name: string;
  network: string;
  createdAt: string;
  devices: CohortDevice[];
  numberOfDevices: number;
}

export interface CohortResponse {
  success: boolean;
  message: string;
  meta: {
    total: number;
    limit: number;
    skip: number;
    page: number;
    totalPages: number;
  };
  cohorts: Cohort[];
}

// Lightweight cohort projection returned by /devices/cohorts/summary —
// one call resolves names for a whole id set (no per-cohort lookups).
export interface CohortSummary {
  _id: string;
  name: string;
  network?: string;
  visibility?: boolean;
  cohort_tags?: string[];
  groups?: string[];
  createdAt?: string;
}

export interface CohortsSummaryResponse {
  success: boolean;
  message: string;
  cohorts: CohortSummary[];
}

// Grids summary types
export interface GridSite {
  _id: string;
  name: string;
  formatted_name: string;
  approximate_latitude: number;
  approximate_longitude: number;
  country: string;
  region: string;
  district: string;
  county: string;
  sub_county?: string;
  parish?: string;
  city: string;
  search_name: string;
  location_name: string;
}

export interface Grid {
  _id: string;
  groups: string[];
  visibility: boolean;
  name: string;
  admin_level: string;
  network: string;
  long_name: string;
  createdAt: string;
  sites: GridSite[];
  numberOfSites: number;
}

export interface GridsSummaryMeta {
  total: number;
  limit: number;
  skip: number;
  page: number;
  totalPages: number;
  nextPage?: string;
}

export interface GridsSummaryResponse {
  success: boolean;
  message: string;
  meta: GridsSummaryMeta;
  grids: Grid[];
}

export interface GridsSummaryParams {
  skip?: number;
  admin_level?: string;
  limit?: number;
  search?: string;
}

/**
 * A city-level spatial air-quality heatmap returned as a base64 PNG.
 * Bounds are documented as [[southWestLat, southWestLng], [northEastLat,
 * northEastLng]]. Mapbox consumers must convert this latitude/longitude
 * ordering to its image-source coordinate ordering before rendering.
 */
export interface SpatialHeatmap {
  bounds: [[number, number], [number, number]];
  city: string;
  id: string;
  image: string;
  message: string;
}

// Device category / summary-count types (Platform Overview)

/** Category filter for `/devices/summary/count`. */
export type DeviceSummaryCategory = 'lowcost' | 'bam' | 'gas';

/** Normalized numeric counts returned by `getDeviceSummaryCountAuthenticated`. */
export interface DeviceSummaryCount {
  total_monitors: number;
  operational: number;
  transmitting: number;
  not_transmitting: number;
  data_available: number;
}

/** Query params accepted by the summary-count endpoint. */
export interface DeviceSummaryCountParams {
  category: DeviceSummaryCategory;
  status?: string;
  network?: string;
  group_id?: string;
  cohort_id?: string;
}

/**
 * Raw shapes the `/devices/summary/count` endpoint has been observed to return.
 * The counts live under `data`, under `summary`, or at the top level depending on
 * the consumer — the service layer normalizes all three into `DeviceSummaryCount`.
 */
export interface DeviceSummaryCountRawResponse {
  success?: boolean;
  message?: string;
  data?: Partial<DeviceSummaryCount>;
  summary?: Partial<DeviceSummaryCount>;
  total_monitors?: number;
  operational?: number;
  transmitting?: number;
  not_transmitting?: number;
  data_available?: number;
}

// Countries list types
export interface CountryData {
  country: string;
  sites: number;
  flag_url: string;
}

export interface CountriesResponse {
  success: boolean;
  message: string;
  countries: CountryData[];
}

// Map readings types
export interface AQIRange {
  min: number;
  max: number | null;
}

export interface AQIRanges {
  good: { min: number; max: number };
  moderate: { min: number; max: number };
  u4sg: { min: number; max: number };
  unhealthy: { min: number; max: number };
  very_unhealthy: { min: number; max: number };
  hazardous: { min: number; max: number | null };
}

export interface Averages {
  dailyAverage: number;
  percentageDifference: number;
  weeklyAverages: {
    currentWeek: number;
    previousWeek: number;
  };
  /**
   * True when the recent week had enough data for the averages to be
   * meaningful. Optional: older backend deployments omit it.
   */
  hasSufficientData?: boolean;
}

export interface DeviceCategories {
  primary_category?: string;
  deployment_category?: string;
  mobile_category?: string;
  ownership_category?: string;
  all_categories?: string[];
  is_mobile?: boolean;
  is_static?: boolean;
  is_lowcost?: boolean;
  is_bam?: boolean;
  is_gas?: boolean;
}

export interface HealthTip {
  title: string;
  description: string;
  image: string;
  tag_line: string;
}

export interface MapSiteDetails {
  _id: string;
  formatted_name: string;
  location_name: string;
  search_name: string;
  town?: string;
  city: string;
  district: string;
  county: string;
  region: string;
  country: string;
  name: string;
  approximate_latitude: number;
  approximate_longitude: number;
  bearing_in_radians: number;
  data_provider: string;
  description: string;
  site_category: {
    tags: string[];
    category: string;
  };
}

export interface MapReading {
  _id: string;
  site_id: string;
  time: string;
  aqi_category: string;
  aqi_color: string;
  aqi_color_name: string;
  aqi_index: number;
  aqi_ranges: AQIRanges;
  averages: Averages;
  createdAt: string;
  device: string;
  device_categories?: DeviceCategories;
  device_id: string;
  frequency: string;
  health_tips: HealthTip[];
  is_reading_primary: boolean;
  no2: {
    value: number | null;
  };
  pm10: {
    value: number | null;
  };
  pm2_5: {
    value: number | null;
  };
  siteDetails: MapSiteDetails;
  timeDifferenceHours: number;
  updatedAt: string;
}

export interface MapReadingsResponse {
  success: boolean;
  message: string;
  measurements: MapReading[];
}

// Measurements v2 endpoints — /devices/measurements/{cohorts,sites,devices}/...
// Response envelope is shared across recent / historical / averages routes:
//   { success, isCache?, message, meta?, measurements }
// `meta` is present on list-style responses (recent/historical) and absent on
// the site-averages route (which returns an averages object instead).

export interface MeasurementValue {
  value: number | null;
}

export interface MeasurementPollutants {
  pm2_5?: MeasurementValue;
  pm10?: MeasurementValue;
  no2?: MeasurementValue;
}

export interface MeasurementDeviceDetails {
  _id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  isOnline?: boolean;
  lastRawData?: string;
  rawOnlineStatus?: boolean;
  latest_pm2_5?: {
    raw?: { value?: number; time?: string };
    calibrated?: {
      value?: number;
      time?: string;
      uncertainty?: number | null;
      standardDeviation?: number | null;
    };
  };
  deployment_type?: string;
  dateValidStatus?: string;
}

export interface MeasurementMeta {
  total: number;
  page: number;
  pages: number;
  limit: number;
  skip: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  startTime?: string;
  endTime?: string;
  optimized?: boolean;
}

export interface Measurement extends MeasurementPollutants {
  device: string;
  device_id: string;
  site_id: string;
  time: string;
  frequency: string;
  deviceDetails?: MeasurementDeviceDetails;
  is_reading_primary?: boolean;
  health_tips?: HealthTip[];
  averages?: Averages;
  siteDetails?: Partial<MapSiteDetails>;
  [key: string]: unknown;
}

export interface MeasurementsResponse {
  success: boolean;
  isCache?: boolean;
  message: string;
  meta?: MeasurementMeta;
  measurements: Measurement[] | null;
}

export interface SiteAverages {
  dailyAverage: number | null;
  overallAverage?: number | null;
  percentageDifference?: number | null;
  hasSufficientData?: boolean;
  weeklyAverages?: {
    currentWeek: number;
    previousWeek: number;
  };
  isHistorical?: boolean;
}

export interface SiteAveragesResponse {
  success: boolean;
  isCache?: boolean;
  message: string;
  measurements: SiteAverages | SiteAverages[] | null;
}

export interface MeasurementsQueryParams {
  startTime?: string;
  endTime?: string;
  frequency?: 'hourly' | 'daily' | 'raw' | 'minute';
  format?: 'json' | 'csv';
  limit?: number;
  skip?: number;
  metadata?: 'site' | 'site_id' | 'device' | 'device_id';
  primary?: 'yes' | 'no';
  recent?: 'yes' | 'no';
}

// Forecast types – Daily Forecasting API v2

export interface DailyForecastMet {
  air_temperature?: ParsedNumber;
  relative_humidity?: ParsedNumber;
  air_pressure_at_sea_level?: ParsedNumber;
  precipitation_amount?: ParsedNumber;
  cloud_area_fraction?: ParsedNumber;
  wind_speed?: ParsedNumber;
  wind_from_direction?: ParsedNumber;
  wind_direction_compass?: string;
}

export interface DailyForecastAqi {
  aqi_value?: ParsedNumber;
  label?: string;
  trend_message?: string | null;
  aqi_category?: string;
  aqi_color_name?: string;
  aqi_color?: string;
}

export interface DailyForecastItem {
  date: string;
  forecast: {
    pm2_5_mean?: ParsedNumber;
    pm2_5_low?: ParsedNumber;
    pm2_5_high?: ParsedNumber;
    pm2_5_min?: ParsedNumber;
    pm2_5_max?: ParsedNumber;
    forecast_confidence?: ParsedNumber;
  };
  aqi?: DailyForecastAqi;
  met?: DailyForecastMet;
  created_at?: string;
}

export interface DailyForecastSiteDetails {
  site_id: string;
  site_name: string;
  site_latitude?: ParsedNumber;
  site_longitude?: ParsedNumber;
}

export interface DailyForecastSite {
  site_details: DailyForecastSiteDetails;
  start_date?: string;
  end_date?: string;
  days?: number;
  total?: number;
  forecasts: DailyForecastItem[];
}

export interface DailyForecastUnits {
  pm2_5: string;
  air_temperature: string;
  relative_humidity: string;
  air_pressure_at_sea_level: string;
  precipitation_amount: string;
  cloud_area_fraction: string;
  wind_speed: string;
  wind_from_direction: string;
  forecast_confidence: string;
}

export interface DailyForecastScope {
  type?: string;
  id?: string;
  grid_id?: string;
}

export interface DailyForecastResponse {
  success: boolean;
  data: {
    start_date: string;
    end_date: string;
    days: number;
    total: number;
    units: DailyForecastUnits;
    forecasts: DailyForecastSite[];
    scope?: DailyForecastScope;
    sites_count?: number;
    sites_with_forecasts_count?: number;
    site_names?: string[];
  };
}

// Forecast types – Hourly Forecasting API v2

/** Some numeric fields may arrive as a plain number or {source, parsedValue} */
export type ParsedNumber = number | { source: string; parsedValue: number };

/** Extract a usable number from a ParsedNumber */
export function resolveParsedNumber(
  value: ParsedNumber | undefined | null
): number | undefined {
  if (value == null) return undefined;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && 'parsedValue' in value)
    return value.parsedValue;
  return undefined;
}

export interface HourlyForecastMet {
  air_temperature?: ParsedNumber;
  relative_humidity?: ParsedNumber;
  air_pressure_at_sea_level?: ParsedNumber;
  precipitation_amount?: ParsedNumber;
  cloud_area_fraction?: ParsedNumber;
  wind_speed?: ParsedNumber;
  wind_from_direction?: ParsedNumber;
  wind_direction_compass?: string;
}

export interface HourlyForecastAqi {
  aqi_value?: ParsedNumber;
  label?: string;
  trend_message?: string | null;
  aqi_category?: string;
  aqi_color_name?: string;
  aqi_color?: string;
}

export interface HourlyForecastItem {
  timestamp: string;
  forecast: {
    pm2_5_mean?: ParsedNumber;
    pm2_5_q10?: ParsedNumber;
    pm2_5_q90?: ParsedNumber;
    forecast_confidence?: ParsedNumber;
  };
  aqi?: HourlyForecastAqi;
  met?: HourlyForecastMet;
  created_at?: string;
}

export interface HourlyForecastSiteDetails {
  site_id: string;
  site_name: string;
  site_latitude?: ParsedNumber;
  site_longitude?: ParsedNumber;
}

export interface HourlyForecastSite {
  site_details: HourlyForecastSiteDetails;
  start_timestamp?: string;
  end_timestamp?: string;
  hours?: number;
  total?: number;
  page?: number;
  limit?: number;
  total_pages?: number;
  has_next?: boolean;
  forecasts: HourlyForecastItem[];
}

export interface HourlyForecastUnits {
  pm2_5: string;
  air_temperature: string;
  relative_humidity: string;
  air_pressure_at_sea_level: string;
  precipitation_amount: string;
  cloud_area_fraction: string;
  wind_speed: string;
  wind_from_direction: string;
  forecast_confidence: string;
}

export interface HourlyForecastScope {
  type?: string;
  id?: string;
  grid_id?: string;
}

export interface HourlyForecastResponse {
  success: boolean;
  data: {
    start_date: string;
    end_date: string;
    total: number;
    page?: number;
    limit?: number;
    has_next?: boolean;
    units: HourlyForecastUnits;
    forecasts: HourlyForecastSite[];
    scope?: HourlyForecastScope;
    sites_count?: number;
    sites_with_forecasts_count?: number;
    site_names?: string[];
  };
}

// Legacy forecast types (kept for backward compatibility)
export interface ForecastData {
  time: string;
  pm2_5: number;
  aqi_category: string;
  aqi_color: string;
  aqi_color_name: string;
}

export interface ForecastResponse {
  forecasts: ForecastData[];
  aqi_ranges: AQIRanges;
}
export interface VerifyEmailResponse {
  success: boolean;
  message: string;
}

// User Checklist Types
export interface ChecklistItem {
  _id: string;
  title: string;
  completed: boolean;
  status: 'not started' | 'in progress' | 'completed' | 'started';
  videoProgress: number;
  completionDate: string | null;
}

export interface UserChecklist {
  _id: string;
  user_id: string;
  items: ChecklistItem[];
}

export interface GetUserChecklistResponse {
  success: boolean;
  message: string;
  checklists: UserChecklist[];
}

export interface UpdateChecklistItem {
  _id?: string; // Optional for new items, required for updates
  title?: string;
  completed?: boolean;
  completionDate?: string | null;
  videoProgress?: number;
  status?: 'not started' | 'in progress' | 'completed' | 'started';
}

export interface UpdateUserChecklistRequest {
  user_id: string;
  items: UpdateChecklistItem[];
}

export interface UpdateUserChecklistResponse {
  success: boolean;
  message: string;
  checklist: UserChecklist;
}

// Client management types
export interface Client {
  _id: string;
  isActive: boolean;
  ip_addresses: string[];
  name: string;
  requireClientSecret: boolean;
  enforce_origin?: boolean;
  allowed_origins?: string[];
  client_secret: string;
  user: {
    firstName: string;
    lastName: string;
    email: string;
    loginCount: number;
    preferredTokenStrategy?: string;
    phoneNumber?: number;
    theme?: {
      primaryColor: string;
      mode: string;
      interfaceStyle: string;
      contentLayout: string;
    };
  };
  access_token?: ClientAccessToken;
}

export interface GetClientsResponse {
  success: boolean;
  message: string;
  meta: {
    total: number;
    skip: number;
    limit: number;
    page: number;
    pages: number;
  };
  clients: Client[];
}

export interface CreateClientRequest {
  name: string;
  user_id?: string;
  ip_addresses?: string[];
  enforce_origin?: boolean;
  allowed_origins?: string[];
}

export interface CreateClientResponse {
  success: boolean;
  message: string;
  client: Client;
}

export interface UpdateClientRequest {
  name?: string;
  ip_addresses?: string[];
  require_secret?: boolean;
  enforce_origin?: boolean;
  allowed_origins?: string[];
}

export interface UpdateClientResponse {
  success: boolean;
  message: string;
  client: Client;
}

export interface ActivateClientRequest {
  isActive: boolean;
}

export interface ActivateClientResponse {
  success: boolean;
  message: string;
  client: Client;
}

export interface DeclineClientActivationResponse {
  success: boolean;
  message: string;
  declined_client: Client;
}

export interface RequestClientActivationResponse {
  success: boolean;
  message: string;
}

export interface GenerateTokenRequest {
  name: string;
  client_id: string;
}

export interface GenerateTokenResponse {
  success: boolean;
  message: string;
  token: ClientAccessToken;
}

export interface DeleteClientResponse {
  success: boolean;
  message: string;
}

export interface RefreshClientSecretResponse {
  success: boolean;
  message: string;
  client: Client;
}

export interface GetClientByIdResponse {
  success: boolean;
  message: string;
  clients: Client[];
}

export interface TokenAccessSchedule {
  enabled: boolean;
  allowed_days: number[];
  allowed_hours_utc: {
    start: number;
    end: number;
  };
}

export interface TokenRequestPattern {
  auto_suspended?: boolean;
  suspension_reason?: string | null;
  suspended_at?: string | null;
}

export interface ClientAccessToken {
  _id: string;
  permissions: string[];
  scopes: string[];
  expiredEmailSent: boolean;
  token: string;
  client_id: string;
  name: string;
  expires: string;
  createdAt: string;
  updatedAt: string;
  token_status?: 'active' | 'expired';
  allowed_grids?: string[];
  allowed_cohorts?: string[];
  allowed_origins?: string[];
  access_schedule?: TokenAccessSchedule;
  request_pattern?: TokenRequestPattern;
  __v: number;
}

export interface UpdateTokenSecurityRequest {
  allowed_grids?: string[];
  allowed_cohorts?: string[];
  allowed_origins?: string[];
  access_schedule?: {
    enabled?: boolean;
    allowed_days?: number[];
    allowed_hours_utc?: {
      start?: number;
      end?: number;
    };
  };
  request_pattern?: {
    auto_suspended?: boolean;
  };
}

export interface UpdateTokenSecurityResponse {
  success?: boolean;
  message: string;
  updated_token: ClientAccessToken;
}

export interface BlockedAsn {
  _id: string;
  provider: string;
  asn?: string | null;
  cidr_ranges: string[];
  reason?: string | null;
  active: boolean;
  blockedAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface GetBlockedAsnsResponse {
  success?: boolean;
  message: string;
  blocked_asns: BlockedAsn[];
}

export interface CreateBlockedAsnRequest {
  provider: string;
  asn?: string;
  cidr_ranges?: string[];
  reason?: string;
  active?: boolean;
}

export interface CreateBlockedAsnResponse {
  success?: boolean;
  message: string;
  blocked_asn: BlockedAsn;
}

export interface DeleteBlockedAsnResponse {
  success?: boolean;
  message: string;
  deleted_asn: {
    _id: string;
    provider: string;
  };
}

export interface FlaggedToken {
  _id: string;
  token_suffix: string;
  ip: string;
  user_agent: string;
  honeypot_path: string;
  service: string;
  action_taken: string;
  flagged_at: string;
  resolved: boolean;
  resolved_at: string | null;
  resolution_note: string | null;
}

export interface GetFlaggedTokensResponse {
  success?: boolean;
  message: string;
  flagged_tokens: FlaggedToken[];
}

export interface ResolveFlaggedTokenRequest {
  note?: string;
}

export interface ResolveFlaggedTokenResponse {
  success?: boolean;
  message: string;
  flagged_token: {
    _id: string;
    resolved: boolean;
    resolved_at: string | null;
    resolution_note: string | null;
  };
}

// Application email configuration types
export interface ApplicationEmailConfiguration {
  _id: string;
  adminCCEmails: string;
  applicationEmails: string[];
  createdAt?: string;
  updatedAt?: string;
  __v?: number;
}

export interface GetApplicationEmailConfigurationsResponse {
  success: boolean;
  message: string;
  applicationEmailConfigurations: ApplicationEmailConfiguration[];
  total?: number;
}

export interface CreateApplicationEmailConfigurationRequest {
  adminCCEmails: string;
  applicationEmails?: string[];
}

export interface CreateApplicationEmailConfigurationResponse {
  success: boolean;
  message: string;
  applicationEmailConfiguration: ApplicationEmailConfiguration;
}

export interface UpdateApplicationEmailConfigurationRequest {
  adminCCEmails?: string;
  applicationEmails?: string[];
  addApplicationEmails?: string[];
  removeApplicationEmails?: string[];
}

export interface UpdateApplicationEmailConfigurationResponse {
  success: boolean;
  message: string;
  applicationEmailConfiguration: ApplicationEmailConfiguration;
}

export interface DeleteApplicationEmailConfigurationResponse {
  success: boolean;
  message: string;
  applicationEmailConfiguration: ApplicationEmailConfiguration;
}

// Preferences types
export interface Site {
  isFeatured?: boolean;
  _id: string;
  formatted_name?: string;
  search_name: string;
  /** Canonical display-name chain member (search_name → location_name → …). */
  location_name?: string;
  parish?: string;
  sub_county?: string;
  city?: string;
  district?: string;
  county?: string;
  region?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  name?: string;
  approximate_latitude?: number;
  approximate_longitude?: number;
  generated_name?: string;
  createdAt?: string;
}

export interface Theme {
  primaryColor: string;
  mode: 'light' | 'dark' | 'system';
  interfaceStyle: 'default' | 'bordered';
  contentLayout: 'compact' | 'wide';
}

export interface Period {
  label: string;
  value?: string;
  unitValue?: number;
  unit?: string;
}

export interface UserPreference {
  _id: string;
  pollutant: string;
  frequency: string;
  startDate: string;
  endDate: string;
  chartType: string;
  chartTitle: string;
  chartSubTitle: string;
  airqloud_id: string;
  grid_id: string;
  network_id: string;
  group_id: string;
  site_ids: string[];
  device_ids: string[];
  user_id: string;
  period: Period;
  selected_sites: Site[];
  createdAt: string;
  updatedAt: string;
  __v: number;
  lastAccessed: string;
  theme: Theme;
}

export interface GetUserPreferencesResponse {
  success: boolean;
  message: string;
  preference: UserPreference;
}

export interface UpdateUserPreferencesRequest {
  user_id: string;
  group_id: string;
  selected_sites: Site[];
}

export interface UpdateUserPreferencesResponse {
  success: boolean;
  message: string;
}

export interface GetUserPreferencesListResponse {
  success: boolean;
  message: string;
  preferences: UserPreference[];
}

export interface UpdateUserThemeRequest {
  theme: Theme;
}

export interface UpdateUserThemeResponse {
  success: boolean;
  message: string;
}

export interface GetGroupThemeResponse {
  success: boolean;
  message: string;
  data: Theme;
}

export interface GetUserThemeResponse {
  success: boolean;
  message: string;
  data: Theme;
}

export interface UpdateOrganizationGroupThemeRequest {
  primaryColor: string;
  mode: 'light' | 'dark' | 'system';
  interfaceStyle: 'default' | 'bordered';
  contentLayout: 'compact' | 'wide';
}

export interface UpdateOrganizationGroupThemeResponse {
  success: boolean;
  message: string;
  data: Theme;
}

// Analytics types
export interface AnalyticsChartRequest {
  sites: string[];
  cursor?: string;
  startDateTime: string;
  endDateTime: string;
  chartType: string;
  frequency: string;
  pollutants: string[];
  organisationName?: string;
  metaDataFields?: Array<'latitude' | 'longitude' | 'site_id'>;
}

export interface AnalyticsPaginationMetadata {
  /** Number of records in this response page. */
  total_count: number;
  has_more: boolean;
  next: string | null;
}

export interface ChartDataPoint {
  site_id?: string;
  label?: string;
  value?: number | string | { value?: number };
  time?: string | number;
  generated_name?: string;
  device_id?: string;
  name?: string;
  search_name?: string;
  location_name?: string;
  formatted_name?: string;
  date?: string;
  timestamp?: string | number;
  datetime?: string;
  pm2_5?: number | string | { value?: number };
  pm10?: number | string | { value?: number };
  pm25?: number | string;
  pm25Value?: number | string;
  pm10Value?: number | string;
  count?: number;
  [key: string]: unknown;
}

export interface AnalyticsChartResponse {
  status: string;
  message: string;
  chart_type: string;
  data: ChartDataPoint[];
  metadata: AnalyticsPaginationMetadata | null;
}

// Data download types
export interface AnalyticsReportRequest {
  cohort_id: string;
  start_time: string;
  end_time: string;
}

export interface AnalyticsReportAggregateRow {
  date?: string;
  timestamp?: string;
  hour?: number;
  day?: string;
  month?: number;
  month_name?: string;
  year?: number;
  site_name?: string;
  site_latitude?: number | null;
  site_longitude?: number | null;
  city?: string;
  region?: string;
  country?: string;
  pm2_5_raw_value?: number | null;
  pm2_5_calibrated_value?: number | null;
  pm10_raw_value?: number | null;
  pm10_calibrated_value?: number | null;
  [key: string]: string | number | null | undefined;
}

export interface AnalyticsReportDeviceSummary {
  device_ids: string[];
  number_of_devices: number;
  'cohort name'?: string[];
}

export interface AnalyticsReportPeriod {
  startTime: string;
  endTime: string;
}

export interface AnalyticsReport {
  status: string;
  message?: string;
  // Client-populated (not returned by the backend): list of periods the report
  // service rejected after adaptive splitting. Lets the UI flag gaps in the
  // merged totals. Undefined when every window succeeded.
  unavailablePeriods?: AnalyticsReportPeriod[];
  cohort_id: string;
  devices: AnalyticsReportDeviceSummary;
  period: AnalyticsReportPeriod;
  daily_mean_pm: AnalyticsReportAggregateRow[];
  datetime_mean_pm: AnalyticsReportAggregateRow[];
  diurnal: AnalyticsReportAggregateRow[];
  annual_pm: AnalyticsReportAggregateRow[];
  monthly_pm: AnalyticsReportAggregateRow[];
  pm_by_month_year: AnalyticsReportAggregateRow[];
  pm_by_month_name: AnalyticsReportAggregateRow[];
  site_monthly_mean_pm: AnalyticsReportAggregateRow[];
  site_annual_mean_pm: AnalyticsReportAggregateRow[];
  site_mean_pm: AnalyticsReportAggregateRow[];
  mean_pm_by_city: AnalyticsReportAggregateRow[];
  mean_pm_by_country: AnalyticsReportAggregateRow[];
  mean_pm_by_region: AnalyticsReportAggregateRow[];
  mean_pm_by_day_of_week: AnalyticsReportAggregateRow[];
  mean_pm_by_day_hour: AnalyticsReportAggregateRow[];
}

export interface AnalyticsReportResponse {
  airquality: AnalyticsReport;
}

export interface DataDownloadRequest {
  datatype: 'calibrated' | 'raw' | 'averaged' | 'consolidated';
  downloadType: 'csv' | 'json';
  endDateTime: string;
  frequency: 'raw' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  minimum: boolean;
  outputFormat: 'airqo-standard' | 'aqcsv';
  pollutants: string[];
  startDateTime: string;
  sites?: string[];
  device_ids?: string[];
  device_names?: string[];
  metaDataFields?: string[];
  weatherFields?: string[];
  device_category?:
    | 'lowcost'
    | 'bam'
    | 'mobile'
    | 'gas'
    | 'general'
    | 'satellite';
  grid_ids?: string[];
  cohort_ids?: string[];
  cursor?: string;
}

export interface DataDownloadItem {
  device_id?: string;
  site_id?: string;
  site_name?: string;
  pm10?: number;
  pm2_5_calibrated_value?: number;
  pm10_calibrated_value?: number;
  latitude?: number;
  pm2_5?: number;
  longitude?: number;
  temperature?: number;
  humidity?: number;
  datetime?: string;
  network?: string;
  device_name?: string;
  frequency?: string;
  [key: string]: unknown;
}

export interface DataDownloadResponse {
  status: string;
  message: string;
  data: DataDownloadItem[];
  metadata: AnalyticsPaginationMetadata | null;
}

// Recent readings types
export interface RecentReadingRequest {
  site_id: string; // comma-separated site IDs
  site_ids?: string[];
}

export interface AQIRanges {
  good: { min: number; max: number };
  moderate: { min: number; max: number };
  u4sg: { min: number; max: number };
  unhealthy: { min: number; max: number };
  very_unhealthy: { min: number; max: number };
  hazardous: { min: number; max: number | null };
}

export interface Averages {
  dailyAverage: number;
  percentageDifference: number;
  weeklyAverages: {
    currentWeek: number;
    previousWeek: number;
  };
  /**
   * True when the recent week had enough data for the averages to be
   * meaningful. Optional: older backend deployments omit it.
   */
  hasSufficientData?: boolean;
}

export interface HealthTip {
  title: string;
  description: string;
  image: string;
  tag_line: string;
}

export interface PollutantValue {
  value: number | null;
}

export interface SiteDetails {
  _id: string;
  formatted_name: string;
  street: string;
  parish: string;
  village: string;
  sub_county: string;
  town: string;
  city: string;
  district: string;
  county: string;
  region: string;
  country: string;
  name: string;
  description: string;
  location_name: string;
  search_name: string;
  approximate_latitude: number;
  approximate_longitude: number;
  data_provider: string;
  site_category: {
    tags: string[];
    category: string;
  };
}

export interface RecentReading {
  _id: string;
  site_id: string;
  time: string;
  __v: number;
  aqi_category: string;
  /**
   * Hex color WITHOUT leading # (e.g. "ECAA06") — prepend # before use as
   * CSS color.
   */
  aqi_color: string;
  aqi_color_name: string;
  /** Numeric AQI index (e.g. 72) shown alongside the category. */
  aqi_index: number;
  aqi_ranges: AQIRanges;
  averages: Averages;
  createdAt: string;
  device: string;
  device_categories?: DeviceCategories;
  device_id: string;
  frequency: string;
  health_tips: HealthTip[];
  is_reading_primary: boolean;
  no2: PollutantValue;
  pm10: PollutantValue;
  pm2_5: PollutantValue;
  siteDetails: SiteDetails;
  timeDifferenceHours: number;
  updatedAt: string;
}

export interface RecentReadingsResponse {
  success: boolean;
  message: string;
  measurements: RecentReading[];
}

export interface ComparisonSiteReading {
  site_id: string;
  site: {
    name: string;
    location_name: string;
    city: string;
    country: string;
    latitude: number | null;
    longitude: number | null;
  } | null;
  has_reading: boolean;
  time: string | null;
  time_difference_hours: number | null;
  aqi: {
    index: number;
    category: string;
    color_name: string;
    color: string;
  } | null;
  pollutants: {
    pm2_5: { value: number | null } | null;
    pm10: { value: number | null } | null;
    no2: { value: number | null } | null;
  } | null;
}

export interface ComparisonReadingsResponse {
  success: boolean;
  message: string;
  readings: ComparisonSiteReading[];
}

export interface SavedComparisonSite {
  id: string;
  name?: string;
  location?: string;
  city?: string;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface SavedComparison {
  id: string;
  user_id: string;
  group_id: string;
  name: string;
  site_ids: string[];
  sites: SavedComparisonSite[];
  created_at: string;
  updated_at: string;
}

export interface SavedComparisonListParams {
  group_id: string;
  limit?: number;
  skip?: number;
  search?: string;
}

export interface SavedComparisonListResponse {
  success: boolean;
  message: string;
  comparisons: SavedComparison[];
  meta: {
    total: number;
    total_pages: number;
    page: number;
    skip: number;
    limit: number;
  };
}

export interface SavedComparisonResponse {
  success: boolean;
  message: string;
  comparison: SavedComparison;
}

export interface CreateSavedComparisonRequest {
  group_id: string;
  name: string;
  site_ids: string[];
  sites?: SavedComparisonSite[];
}

export interface UpdateSavedComparisonRequest {
  name?: string;
  site_ids?: string[];
  sites?: SavedComparisonSite[];
}

// Organization Request Types
export interface BrandingSettings {
  logo_url: string;
  primary_color: string;
  secondary_color: string;
}

export interface CreateOrganizationRequest {
  city: string;
  project_name: string;
  projectName?: string;
  funder_partner?: string;
  funderPartner?: string;
  contact_email: string;
  contact_name: string;
  use_case: string;
  organization_type: 'academic' | 'government' | 'ngo' | 'private' | 'other';
  country: string;
}

export interface CreateOrganizationResponse {
  success: boolean;
  message: string;
  data?: {
    organization_id?: string;
    organization_slug?: string;
    request_id?: string;
    status: string;
  };
}

// Account deletion
export interface InitiateAccountDeletionResponse {
  success: true;
  message: string;
}

export interface ConfirmAccountDeletionResponse {
  success: boolean;
  message: string;
}

// Organization Requests Management Types
export interface OrganizationRequest {
  _id: string;
  status: 'pending' | 'approved' | 'rejected';
  onboarding_completed: boolean;
  onboarding_method: string;
  organization_name?: string;
  organization_slug?: string;
  project_name?: string;
  projectName?: string;
  funder_partner?: string;
  funderPartner?: string;
  city?: string;
  contact_email: string;
  contact_name: string;
  use_case: string;
  organization_type: string;
  country: string;
  branding_settings?: BrandingSettings;
  createdAt: string;
  updatedAt: string;
  __v: number;
  approved_by: string | null;
}

export interface GetOrganizationRequestsResponse {
  success: boolean;
  message: string;
  requests: OrganizationRequest[];
}

export interface ApproveOrganizationRequestResponse {
  success: boolean;
  message: string;
  request?: OrganizationRequest;
}

export interface RejectOrganizationRequestResponse {
  success: boolean;
  message: string;
  request?: OrganizationRequest;
}

// Group Join Request Types
export interface GroupJoinRequest {
  _id: string;
  status: 'pending' | 'approved' | 'rejected';
  email: string;
  targetId: string;
  requestType: 'group';
  updatedAt: string;
  createdAt: string;
  user: {
    _id: string;
    analyticsVersion: number;
    isActive: boolean;
    loginCount: number;
    subscriptionStatus: string;
    automaticRenewal: boolean;
    interests?: string[];
    firstName: string;
    lastName: string;
    theme: {
      primaryColor: string;
      mode: string;
      interfaceStyle: string;
      contentLayout: string;
    };
    createdAt: string;
    interestsDescription?: string;
    lastLogin: string;
    preferredTokenStrategy: string;
  };
}

export interface GetGroupJoinRequestsResponse {
  success: boolean;
  message: string;
  requests: GroupJoinRequest[];
}

// Discover-groups envelope for the users/groups/discover endpoint.
// Returns the same group documents as the users/groups collection endpoint.
export interface DiscoverGroupsResponse {
  success: boolean;
  message: string;
  groups: Group[];
}

export interface RequestGroupAccessResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

// Group Information Types
export interface GroupUser {
  _id: string;
  verified: boolean;
  permissions: string[];
  firstName: string;
  lastName: string;
  email: string;
  description?: string;
  country?: string;
  isActive: boolean;
  lastLogin: string;
  timezone?: string;
  loginCount: number;
  analyticsVersion: number;
  theme: {
    primaryColor: string;
    mode: string;
    interfaceStyle: string;
    contentLayout: string;
  };
  preferredTokenStrategy: string;
  jobTitle?: string;
  website?: string;
  category?: string;
}

export interface GroupManager {
  _id: string;
  verified: boolean;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle?: string;
  website?: string;
  description?: string;
  category?: string;
  country?: string;
  isActive: boolean;
  lastLogin: string;
  timezone?: string;
  loginCount: number;
  analyticsVersion: number;
  theme: {
    primaryColor: string;
    mode: string;
    interfaceStyle: string;
    contentLayout: string;
  };
  preferredTokenStrategy: string;
}

export interface GroupDetails {
  _id: string;
  grp_status: string;
  grp_title: string;
  grp_description: string;
  createdAt: string;
  grp_profile_picture: string;
  grp_image: string;
  organization_slug: string;
  grp_country: string;
  grp_industry: string;
  grp_timezone: string;
  grp_website: string;
  numberOfGroupUsers: number;
  grp_users: GroupUser[];
  grp_manager: GroupManager;
}

export interface GetGroupDetailsResponse {
  success: boolean;
  message: string;
  group: GroupDetails;
}

// Send Group Invite Types
export interface SendGroupInviteRequest {
  emails: string[];
}

export interface SendGroupInviteResponse {
  success: boolean;
  message: string;
}

// Update Group Details Types
export interface UpdateGroupDetailsRequest {
  grp_title?: string;
  grp_status?: string;
  grp_tasks?: number;
  grp_description?: string;
  grp_manager?: string;
  grp_manager_username?: string;
  grp_manager_firstname?: string;
  grp_manager_lastname?: string;
  grp_website?: string;
  grp_industry?: string;
  grp_country?: string;
  grp_timezone?: string;
  grp_image?: string;
  grp_profile_picture?: string;
}

export interface UpdateGroupDetailsResponse {
  success: boolean;
  message: string;
  group: GroupDetails;
}

// Unassign User from Group Types
export interface UnassignUserFromGroupResponse {
  success: boolean;
  message: string;
  data: {
    _id: string;
    email: string;
    firstName: string;
    lastName: string;
    userName: string;
  };
}

// Leave Group Types
export interface LeaveGroupResponse {
  success: boolean;
  message: string;
  left_group: {
    _id: string;
    email: string;
    firstName: string;
    lastName: string;
    userName: string;
  };
}

// Set Group Manager Types
export interface SetGroupManagerResponse {
  success: boolean;
  message: string;
  data: {
    updated_group: {
      _id: string;
      grp_manager: string;
      grp_title?: string;
      grp_description?: string;
    };
  };
}

// Update Group Title Types
export interface UpdateGroupTitleRequest {
  grp_title: string;
}

export interface UpdateGroupTitleResponse {
  success: boolean;
  message: string;
  group: {
    _id: string;
    grp_title: string;
    grp_status: string;
    grp_description?: string;
    grp_manager?: string;
    organization_slug?: string;
  };
}

// Organization (group) summary list - System → Organization Management.
// Backed by GET /users/groups/summary, which pages with limit/skip and has
// no total/meta, so consumers page until a short page comes back.
export interface GroupSummary {
  _id: string;
  grp_status: string;
  grp_profile_picture: string;
  grp_title: string;
  organization_slug: string;
  numberOfGroupUsers: number;
  cohorts?: string[];
  onboarding_checklist?: {
    is_dismissed: boolean;
    completed_steps: string[];
  };
  // Extended profile fields — same names as GroupDetails, but only present
  // on some summaries, so they stay optional here.
  grp_description?: string;
  grp_image?: string;
  grp_country?: string;
  grp_industry?: string;
  grp_timezone?: string;
  grp_website?: string;
  createdAt?: string;
}

export interface GetGroupsSummaryResponse {
  success: boolean;
  message: string;
  groups: GroupSummary[];
}

export interface GetGroupsSummaryParams {
  limit?: number;
  skip?: number;
}

// User assigned to a group - GET /users/groups/{group_id}/assigned-users.
// Role fields are flat on the user object and optional (a user may have no
// role attached yet).
export interface GroupAssignedUser {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  userName: string;
  isActive: boolean;
  jobTitle?: string;
  lastLogin?: string;
  profilePicture?: string;
  createdAt?: string;
  userType?: string;
  role_name?: string;
  role_id?: string;
  role_permissions?: RolePermission[];
}

export interface GetGroupAssignedUsersResponse {
  success: boolean;
  message: string;
  data: GroupAssignedUser[];
}

// Bulk unassign users from a group
export interface UnassignManyUsersFromGroupRequest {
  user_ids: string[];
}

export interface UnassignManyUsersFromGroupResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

// Delete a group. Staging currently returns 501 with the backend message
// ("Group deletion temporarily disabled") — that message must surface as-is.
export interface DeleteGroupResponse {
  success: boolean;
  message: string;
}

// One actor in a group activity entry - GET /users/groups/{group_id}/activity-log.
export interface GroupActivityActor {
  user_id: string;
  email: string;
}

// The user an activity was performed on. Only a name is present for some
// membership events, so every field stays optional.
export interface GroupActivityTarget {
  user_id?: string;
  email?: string;
  name?: string;
}

export interface GroupActivity {
  id: string;
  // Free-form on purpose: the backend adds new types and the endpoint
  // enum-validates its own `activity_type` filter, so unknown values must
  // still render (humanised with a fallback) instead of narrowing to a union.
  activity_type: string;
  actor?: GroupActivityActor;
  target_user?: GroupActivityTarget;
  timestamp: string;
}

// The activity-log endpoint pages with limit/skip (it ignores `page`) and
// returns no total count, so consumers treat a full page as "there may be
// more" and page until a short page comes back.
export interface GetGroupActivityLogResponse {
  success: boolean;
  message: string;
  data: {
    activities: GroupActivity[];
    group_name: string;
    filters_applied: Record<string, string>;
  };
}

// Only filters the backend actually honours. `activity_type` is deliberately
// absent: the endpoint enum-validates it and rejects known-looking values, so
// type filtering stays client-side.
export interface GetGroupActivityLogParams {
  limit?: number;
  skip?: number;
  user_id?: string;
  start_date?: string;
  end_date?: string;
}

// User Statistics Types
export interface UserStatisticsUser {
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  _id: string;
}

export interface UserStatisticsCategory {
  number: number;
  details: UserStatisticsUser[];
}

export interface UserStatistics {
  users: UserStatisticsCategory;
  active_users: UserStatisticsCategory;
  api_users: UserStatisticsCategory;
}

export interface GetUserStatisticsResponse {
  success: boolean;
  message: string;
  users_stats: UserStatistics;
}

// User Statistics Breakdown Types (pre-aggregated analytics endpoint)
export interface UserStatsBreakdownAccountStatus {
  active: number;
  inactive: number;
}

export interface UserStatsBreakdownVerificationStatus {
  verified: number;
  unverified: number;
}

export interface UserStatsBreakdownOrganization {
  organization: string;
  count: number;
}

export interface UserStatsBreakdownRangeCount {
  range: string;
  count: number;
}

export interface UserStatsBreakdownSignupPeriod {
  period: string;
  count: number;
}

export interface UserStatsBreakdownGroup {
  group: string;
  count: number;
}

export interface UserStatsGrowthMetric {
  current: number;
  previous: number;
  percentChange: number;
}

export interface UserStatsBreakdownGrowth {
  newUsers: UserStatsGrowthMetric;
  activeUsers: UserStatsGrowthMetric;
}

export interface UserStatsBreakdownRole {
  role: string;
  count: number;
}

export interface UserStatsBreakdownCountry {
  country: string;
  count: number;
}

export interface UserStatsVerificationCohort {
  period: string;
  total: number;
  verified: number;
  verificationRate: number;
}

export interface UserStatsVerificationFunnel {
  byCohort: UserStatsVerificationCohort[];
  unverifiedAging: UserStatsBreakdownRangeCount[];
}

export interface UserStatsBreakdown {
  accountStatus: UserStatsBreakdownAccountStatus;
  verificationStatus: UserStatsBreakdownVerificationStatus;
  organizations: UserStatsBreakdownOrganization[];
  loginActivity: UserStatsBreakdownRangeCount[];
  signupsOverTime: UserStatsBreakdownSignupPeriod[];
  topGroups: UserStatsBreakdownGroup[];
  growth: UserStatsBreakdownGrowth;
  roles: UserStatsBreakdownRole[];
  geography: UserStatsBreakdownCountry[];
  verificationFunnel: UserStatsVerificationFunnel;
}

export interface UserStatsBreakdownResponse {
  success: boolean;
  message: string;
  data: UserStatsBreakdown;
}

// User Statistics Export Types (CSV export endpoint)
export type UserStatsExportSegment = 'total' | 'active' | 'verified' | 'api';

export interface UserStatsExportUser {
  _id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  userName?: string;
  organization?: string;
  country?: string;
  isActive?: boolean;
  verified?: boolean;
  loginCount?: number;
  lastLogin?: string;
  createdAt?: string;
  unsubscribed?: boolean;
}

export interface UserStatsExportResponse {
  success: boolean;
  message: string;
  segment: UserStatsExportSegment;
  total: number;
  unsubscribed_total: number;
  skip: number;
  limit: number;
  has_more: boolean;
  users: UserStatsExportUser[];
}

// Subscription Types
export type SubscriptionTier = 'Free' | 'Standard' | 'Premium';

export interface SubscriptionPlan {
  tier: SubscriptionTier;
  name: string;
  price: number;
  currency: string;
  priceId?: string;
  features: string[];
  limits: {
    hourly: number;
    daily: number;
    weekly: number;
    monthly: number;
  };
}

export interface UserSubscription {
  tier: SubscriptionTier;
  status:
    | 'active'
    | 'inactive'
    | 'past_due'
    | 'cancelled'
    | 'trialing'
    | 'paused';
  nextBillingDate?: string | null;
  lastRenewalDate?: string | null;
  automaticRenewal?: boolean;
  currentSubscriptionId?: string | null;
  currentPlanDetails?: {
    priceId?: string | null;
    currency?: string | null;
    billingCycle?: string | null;
  };
  apiRateLimits?: {
    hourlyLimit: number;
    dailyLimit: number;
    weeklyLimit?: number | null;
    monthlyLimit: number;
  };
  // Legacy fields kept for backwards compatibility in older UI code paths.
  startDate?: string;
  endDate?: string;
  autoRenewal?: boolean;
  billingCycle?: 'monthly' | 'annual';
}

export interface ApiUsage {
  hourly: {
    used: number | null;
    limit: number | null;
    resetTime: string;
  };
  daily: {
    used: number | null;
    limit: number | null;
    resetTime: string;
  };
  monthly: {
    used: number | null;
    limit: number | null;
    resetTime: string;
  };
}

export interface GetSubscriptionResponse {
  success: boolean;
  message: string;
  data?: {
    status:
      | 'active'
      | 'inactive'
      | 'past_due'
      | 'cancelled'
      | 'trialing'
      | 'paused';
    tier: SubscriptionTier;
    nextBillingDate?: string | null;
  };
  subscription?: UserSubscription;
  usage?: ApiUsage;
}

export interface GetSubscriptionPlansResponse {
  success: boolean;
  message: string;
  plans: SubscriptionPlan[];
}

// Payment Types
export interface Transaction {
  id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  description: string;
  date: string;
  paymentMethod?: string; // masked, e.g., **** **** **** 1234
  reference?: string;
}

export interface TransactionHistoryResponse {
  success: boolean;
  message: string;
  data?: Transaction[];
  transactions?: Transaction[];
  meta?: {
    total: number;
    page: number;
    totalPages: number;
    limit: number;
  };
}

// Accept Email Invitation Types
export interface AcceptEmailInvitationRequest {
  token: string;
  target_id: string;
}

export interface AcceptEmailInvitationResponse {
  success: boolean;
  message: string;
}

// Pending Invitations Types
export interface PendingInvitationEntity {
  name: string;
  description?: string;
  slug: string;
  type: string;
}

export interface PendingInvitationInviter {
  name: string;
  email: string;
}

export interface PendingInvitation {
  invitation_id: string;
  entity: PendingInvitationEntity;
  inviter: PendingInvitationInviter | null;
  invited_at: string;
  expires_at: string;
  request_type: string;
  target_id: string;
}

export interface GetPendingInvitationsResponse {
  success: boolean;
  message: string;
  invitations: PendingInvitation[];
}

// Accept Invitation Types
export interface AcceptInvitationUser {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface AcceptInvitationOrganization {
  id: string;
  name: string;
  type: string;
}

export interface AcceptInvitationData {
  user: AcceptInvitationUser;
  organization: AcceptInvitationOrganization;
  login_url: string;
  isNewUser: boolean;
}

export interface AcceptInvitationResponse {
  success: boolean;
  message: string;
  data: AcceptInvitationData;
}

// Reject Invitation Types
export interface RejectInvitationData {
  invitation_id: string;
  status: string;
}

export interface RejectInvitationResponse {
  success: boolean;
  message: string;
  data: RejectInvitationData;
}

// Selfie Types
export interface Selfie {
  _id: string;
  hidden: boolean;
  eventId: string;
  imageUrl: string;
  locationName?: string | null;
  pm25Value?: number | null;
  aqiCategory?: string | null;
  displayName?: string | null;
  avatarIcon?: string | null;
  createdAt: string;
  updatedAt: string;
  __v: number;
}

export interface GetSelfiesResponse {
  success: boolean;
  message: string;
  selfies: Selfie[];
  total: number;
}

export interface SelfieActionResponse {
  success: boolean;
  message: string;
  selfie?: Selfie;
}

// Token security bypass (system exemptions) types
export interface BypassEntry {
  type:
    | 'bypass_anomaly_detection'
    | 'bypass_compromise_detection'
    | 'bypass_ip_blacklist';
  expires_at: string | null;
}

export interface BypassedToken {
  token_suffix: string;
  token_name: string;
  client_id: string;
  owner_email: string;
  owner_name: string;
  bypasses: BypassEntry[];
}

export interface GetBypassedTokensResponse {
  success?: boolean;
  message: string;
  bypassed_tokens: BypassedToken[];
}

export interface UpdateTokenBypassRequest {
  bypass_anomaly_detection?: boolean;
  bypass_anomaly_detection_expires_at?: string | null;
  bypass_compromise_detection?: boolean;
  bypass_compromise_detection_expires_at?: string | null;
  bypass_ip_blacklist?: boolean;
  bypass_ip_blacklist_expires_at?: string | null;
  request_pattern?: {
    auto_suspended?: boolean;
  };
}

export interface UpdateTokenBypassResponse {
  success?: boolean;
  message: string;
  data: ClientAccessToken & {
    bypass_anomaly_detection?: boolean;
    bypass_compromise_detection?: boolean;
    bypass_ip_blacklist?: boolean;
  };
}

// Air quality rankings types (device-registry /devices/readings/rankings)
export type RankingsLevel = 'country' | 'city';
export type RankingsSort = 'best' | 'worst';

export interface RankingsParams {
  level?: RankingsLevel;
  sort?: RankingsSort;
  limit?: number;
  country?: string;
}

export interface RankingsHistoryParams {
  level?: RankingsLevel;
  start_year: number;
  end_year: number;
  country?: string;
}

// AQI category strings as returned by the rankings API (snake_case keys,
// e.g. "u4sg", "very_unhealthy"). See mapAqiCategoryToLevel for mapping.
export type RankingsAqiCategory =
  | 'good'
  | 'moderate'
  | 'u4sg'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous';

export interface RankingEntry {
  rank: number;
  name: string;
  level: RankingsLevel;
  country_code: string | null;
  country_name?: string | null;
  avg_pm2_5: number | null;
  aqi_index: number | null;
  aqi_category: RankingsAqiCategory | null;
  site_count: number;
  generated_at: string;
}

export interface RankingsMeta {
  total: number;
  limit: number;
  skip: number;
}

export interface RankingsResponse {
  success: boolean;
  message: string;
  data: RankingEntry[];
  meta?: RankingsMeta;
}

export interface RankingCountry {
  country_code: string;
  country_name: string;
  city_count: number;
  site_count: number;
  latest_reading_at: string | null;
  history_from: number | null;
}

export interface RankingsCountriesResponse {
  success: boolean;
  message: string;
  data: RankingCountry[];
}

export interface RankingYearValue {
  year: number;
  avg_pm2_5: number | null;
  aqi_category: RankingsAqiCategory | null;
  site_count: number;
}

export interface RankingHistoryEntry {
  name: string;
  level: RankingsLevel;
  country_code: string | null;
  country_name?: string | null;
  values: RankingYearValue[];
}

export interface RankingsHistoryResponse {
  success: boolean;
  message: string;
  data: RankingHistoryEntry[];
}

// User chart configuration types (auth-service
// /users/preferences/charts). Contract verified live against staging: charts
// are user-scoped flat documents carrying device_ids/site_ids, a chartConfig
// (fieldId/title/subTitle/chartType/locationColors) and display settings in
// one object; create wraps settings in a `chartConfig` object, updates are
// sent as flat partial fields, and /:chartId/copy duplicates a chart.
export interface GroupChartReferenceLine {
  value: number;
  label?: string;
  color?: string;
  style?: 'solid' | 'dashed' | 'dotted';
}

/** Per-location series color — `id` is a site_id or device_id. */
export interface ChartLocationColor {
  id: string;
  color: string;
}

export interface UserChartConfig {
  _id?: string;
  fieldId: number;
  title: string;
  /** Display subtitle (persisted server-side since the v2 charts API) */
  subTitle?: string;
  chartType: string;
  days?: number;
  /**
   * Explicit saved range (ISO). `days` alone cannot round-trip a custom
   * window — it only says "N days", which reloads as "N days ending today" —
   * so the exact boundaries are persisted alongside it. Older charts (and
   * deployments that don't return these) fall back to the client sidecar and
   * then to `days`; see persistedConfigToDraft.
   */
  startDate?: string;
  endDate?: string;
  /** Human-readable period label mirroring the saved range. */
  period?: Period;
  results?: number;
  showLegend?: boolean;
  showGrid?: boolean;
  showTooltip?: boolean;
  color?: string;
  backgroundColor?: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  referenceLines?: GroupChartReferenceLine[];
  comparisonPeriod?: {
    enabled?: boolean;
    type?: string;
  };
  locationColors?: ChartLocationColor[];
  /** Scope — stored alongside the config on the same document */
  site_ids?: string[];
  device_ids?: string[];
  /** Snapshot display names persisted server-side (v2.1+). Legacy configs: []. */
  sites?: { site_id: string; name: string }[];
  /** Snapshot device display names persisted server-side (v2.1+). Legacy: []. */
  devices?: { device_id: string; name: string }[];
}

export interface ChartListResponse {
  success: boolean;
  message: string;
  data: UserChartConfig[];
}

export interface ChartDetailResponse {
  success: boolean;
  message: string;
  data: UserChartConfig;
}

export interface CreateChartRequest {
  group_id?: string;
  tenant?: string;
  period?: Period;
  /**
   * Exact saved range (ISO). Sent at the top level, like `period`, so the
   * window survives a reload instead of being re-derived from `days`.
   */
  startDate?: string;
  endDate?: string;
  device_ids?: string[];
  site_ids?: string[];
  chartConfig: {
    fieldId: number;
    title: string;
    subTitle?: string;
    chartType: string;
    days?: number;
    color?: string;
    locationColors?: ChartLocationColor[];
    showLegend?: boolean;
    showGrid?: boolean;
    showTooltip?: boolean;
    referenceLines?: GroupChartReferenceLine[];
    /** Snapshot site names — MUST be inside chartConfig for POST (backend asymmetry) */
    sites?: { site_id: string; name: string }[];
    /** Snapshot device names — inside chartConfig for POST */
    devices?: { device_id: string; name: string }[];
  };
}

/** Partial update — fields go top-level (no chartConfig wrapper) */
export interface UpdateChartRequest {
  period?: Period;
  /** Exact saved range (ISO) — see CreateChartRequest.startDate. */
  startDate?: string;
  endDate?: string;
  title?: string;
  subTitle?: string;
  chartType?: string;
  days?: number;
  color?: string;
  locationColors?: ChartLocationColor[];
  showLegend?: boolean;
  showGrid?: boolean;
  showTooltip?: boolean;
  referenceLines?: GroupChartReferenceLine[];
  device_ids?: string[];
  site_ids?: string[];
  /** Snapshot site names — top level for PUT (backend asymmetry) */
  sites?: { site_id: string; name: string }[];
  /** Snapshot device names — top level for PUT */
  devices?: { device_id: string; name: string }[];
}

export interface ChartMutationResponse {
  success: boolean;
  message: string;
  data?: UserChartConfig;
}
