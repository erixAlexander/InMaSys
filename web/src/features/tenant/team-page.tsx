import { PageHeader } from '@/components/layout/page';
import { Notice } from '@/components/ui/feedback';
import { useSession } from '@/features/auth/use-session';
import { MembersPanel } from '@/features/members/members-panel';
import { useMembers } from '@/features/members/members-api';
import { useMyTenant } from './tenant-api';

/** Gestion del equipo desde el area de cliente. */
export default function TeamPage() {
  const { tenantId, user } = useSession();
  const { data: tenant } = useMyTenant();
  const { data: members } = useMembers(tenantId ?? undefined);

  if (!tenantId) return null;

  const seatsTotal = tenant?.limits?.members ?? 0;
  const seatsFull = seatsTotal > 0 && (members?.length ?? 0) >= seatsTotal;

  return (
    <>
      <PageHeader title="Equipo" description="Quién puede entrar a tu cuenta y qué puede hacer." />

      {seatsFull ? (
        <div className="mb-5">
          <Notice tone="caution" title="Sin asientos disponibles">
            Tu plan incluye {seatsTotal} usuarios y ya los estás usando todos. Contacta a soporte
            para ampliarlo.
          </Notice>
        </div>
      ) : null}

      <MembersPanel
        tenantId={tenantId}
        currentUid={user?.uid}
        seatsTotal={seatsTotal}
        description="Los cambios de rol y de acceso surten efecto de inmediato."
      />
    </>
  );
}
