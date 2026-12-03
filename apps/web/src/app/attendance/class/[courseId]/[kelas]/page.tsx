import InstrukturClassAttendance from "@/components/InstrukturClassAttendance";

export default function ClassAttendancePage({
  params,
}: {
  params: { courseId: string; kelas: string };
}) {
  return (
    <InstrukturClassAttendance courseId={params.courseId} kelas={params.kelas} />
  );
}
