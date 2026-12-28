import { Card, CardContent } from "@/components/ui/card";
import { Users, Clock, UserX } from "lucide-react";
import type { StatusFilter } from "./shared";

interface Props {
  statusFilter: StatusFilter;
  setStatusFilter: (filter: StatusFilter) => void;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  finishedCount: number;
}

export function StatusCards({ statusFilter, setStatusFilter, presentCount, lateCount, absentCount, finishedCount }: Props) {
  return (
    <>
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card
          className={`glass-card cursor-pointer transition-all ${statusFilter === "presente" ? "ring-2 ring-success" : ""}`}
          onClick={() => setStatusFilter(statusFilter === "presente" ? "todos" : "presente")}
        >
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-success/20 flex items-center justify-center">
                <Users className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">En Horario</p>
                <p className="text-2xl font-bold">{presentCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card
          className={`glass-card cursor-pointer transition-all ${statusFilter === "tarde" ? "ring-2 ring-warning" : ""}`}
          onClick={() => setStatusFilter(statusFilter === "tarde" ? "todos" : "tarde")}
        >
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-warning/20 flex items-center justify-center">
                <Clock className="w-6 h-6 text-warning" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Tarde</p>
                <p className="text-2xl font-bold">{lateCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card
          className={`glass-card cursor-pointer transition-all ${statusFilter === "ausente" ? "ring-2 ring-destructive" : ""}`}
          onClick={() => setStatusFilter(statusFilter === "ausente" ? "todos" : "ausente")}
        >
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-destructive/20 flex items-center justify-center">
                <UserX className="w-6 h-6 text-destructive" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Ausentes</p>
                <p className="text-2xl font-bold">{absentCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card
          className={`glass-card cursor-pointer transition-all ${statusFilter === "finalizado" ? "ring-2 ring-secondary" : ""}`}
          onClick={() => setStatusFilter(statusFilter === "finalizado" ? "todos" : "finalizado")}
        >
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <Users className="w-6 h-6 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Finalizados</p>
                <p className="text-2xl font-bold">{finishedCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
