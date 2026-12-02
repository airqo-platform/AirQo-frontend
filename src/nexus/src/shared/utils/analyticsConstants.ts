import packageInfo from '../../../package.json';

export const AIRQO_APP_NAME = 'AirQo Nexus';
export const AIRQO_APP_VERSION =
  process.env.NEXT_PUBLIC_APP_VERSION || packageInfo.version;
export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '';

export const ANALYTICS_EVENTS = {
  ORGANIZATION_SELECTOR_OPENED: 'organization_selector_opened',
  ORGANIZATION_SELECTED: 'organization_selected',
  ORGANIZATION_ACCESS_REQUESTED: 'organization_access_requested',
  GROUP_SWITCHED: 'group_switched',
  ORG_COHORT_SELECTOR_OPENED: 'org_cohort_selector_opened',
  ORG_COHORT_SELECTED: 'org_cohort_selected',
  ORG_COHORTS_RETRY_CLICKED: 'org_cohorts_retry_clicked',
} as const;
