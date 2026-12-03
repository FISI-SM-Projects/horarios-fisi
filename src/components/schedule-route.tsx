import { redirect } from "next/navigation";
import { ScheduleApp, type ViewKey } from "@/components/schedule-app";
import { resolveScheduleIdentity } from "@/lib/auth/schedule-identity";
import { getSchedulePayload } from "@/lib/data/schedule-db";

export async function ScheduleRoute({ view }: { view: ViewKey }) {
  const identity = await resolveScheduleIdentity();
  if (!identity) {
    redirect("/sign-in");
  }
  if (view === "docente" && identity.role === "direccion") {
    redirect("/direction");
  }
  const payload = await getSchedulePayload(identity);
  if (!payload.onboarding.complete) {
    redirect("/onboarding");
  }
  return <ScheduleApp initialData={payload} view={view} />;
}
