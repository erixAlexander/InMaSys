import { Badge } from '@/components/ui/badge';
import { TENANT_STATUS_LABEL, type TenantStatus } from '@shared/tenant';

const TONE = {
  active: 'positive',
  trial: 'brand',
  suspended: 'caution',
  archived: 'neutral',
} as const;

export function TenantStatusBadge({ status }: { status: TenantStatus }) {
  return (
    <Badge tone={TONE[status]} dot>
      {TENANT_STATUS_LABEL[status]}
    </Badge>
  );
}
