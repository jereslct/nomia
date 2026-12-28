import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Store } from "lucide-react";
import type { LocationOption } from "./shared";

interface Props {
  locations: LocationOption[];
  branchOpeningMap: Map<string, string>;
}

export function BranchStatus({ locations, branchOpeningMap }: Props) {
  return (
    <>
      {/* Hoy en mis locales (Multi-branch opening semaphore) */}
      {locations.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {locations.map((loc) => {
            const firstEntryTime = branchOpeningMap.get(loc.id);
            return (
              <Card key={loc.id} className="glass-card">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${firstEntryTime ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                      <Store className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{loc.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {firstEntryTime ? `Abierto · 1ª entrada ${firstEntryTime}` : "Sin apertura registrada hoy"}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className={firstEntryTime ? "bg-success/10 text-success border-success/30 shrink-0" : "bg-warning/10 text-warning border-warning/30 shrink-0"}>
                    {firstEntryTime ? "Abierto" : "Pendiente"}
                  </Badge>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
