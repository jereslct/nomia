import { isEntryOnTime, isExitEarly, type ShiftSchedule } from "@/lib/attendanceTime";

export interface AttendanceRecord {
  id: string;
  user_id?: string;
  record_type: string;
  recorded_at: string;
  verification_status?: string;
  location_id: string;
  locations?: {
    name: string;
    organizations?: {
      name: string;
    } | null;
  };
  profiles?: {
    full_name: string;
  };
}

export const isOnTime = (recordedAt: string, schedule: ShiftSchedule): boolean => {
  return isEntryOnTime(recordedAt, schedule);
};

export const isEarlyExit = (recordedAt: string, schedule: ShiftSchedule): boolean => {
  return isExitEarly(recordedAt, schedule);
};

export const formatTime = (dateStr: string) => {
  return new Date(dateStr).toLocaleTimeString("es-AR", {
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
  });
};
