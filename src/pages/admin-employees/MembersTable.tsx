import type { Dispatch, SetStateAction } from "react";
import { ChevronLeft, ChevronRight, Phone, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getEntryStatusBadge, getInitials, getStatusText, type OrganizationMember } from "./shared";

interface Props {
  paginatedMembers: OrganizationMember[];
  selectedMemberIds: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: (members: OrganizationMember[]) => void;
  currentPage: number;
  setCurrentPage: Dispatch<SetStateAction<number>>;
  totalPages: number;
  total: number;
  PAGE_SIZE: number;
  showOrganization?: boolean;
  onRemove?: (id: string) => void;
}

export function MembersTable({ paginatedMembers, selectedMemberIds, onToggle, onToggleAll, currentPage, setCurrentPage, totalPages, total, PAGE_SIZE, showOrganization, onRemove }: Props) {
  return (
    <>
      <div className="rounded-lg border border-border overflow-hidden">
        <Table className="table-cards">
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-10" data-keep>
                <Checkbox
                  checked={paginatedMembers.length > 0 && paginatedMembers.every((m) => selectedMemberIds.has(m.id))}
                  onCheckedChange={() => onToggleAll(paginatedMembers)}
                  aria-label="Seleccionar todos"
                />
                <span className="sm:hidden" aria-hidden="true">Seleccionar todos</span>
              </TableHead>
              <TableHead className="font-semibold">Empleado</TableHead>
              <TableHead className="font-semibold hidden sm:table-cell">Email</TableHead>
              <TableHead className="font-semibold hidden lg:table-cell">Teléfono</TableHead>
              {showOrganization && <TableHead className="font-semibold hidden md:table-cell">Organización</TableHead>}
              <TableHead className="font-semibold">Estado</TableHead>
              <TableHead className="font-semibold hidden sm:table-cell">Solicitud</TableHead>
              <TableHead className="font-semibold hidden lg:table-cell">Fecha</TableHead>
              {onRemove && <TableHead className="font-semibold text-right">Acciones</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedMembers.map((member) => (
              <TableRow key={member.id} className={`hover:bg-muted/30 ${selectedMemberIds.has(member.id) ? "bg-primary/5" : ""}`}>
                <TableCell>
                  <Checkbox
                    checked={selectedMemberIds.has(member.id)}
                    onCheckedChange={() => onToggle(member.id)}
                    aria-label={`Seleccionar ${member.invited_email}`}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar className="w-9 h-9">
                      <AvatarImage src={member.profile?.avatar_url || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                        {getInitials(member.profile?.full_name || member.invited_email.split("@")[0])}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium">
                      {member.profile?.full_name || member.invited_email.split("@")[0]}
                    </span>
                  </div>
                </TableCell>
                <TableCell data-label="Email" className="text-muted-foreground hidden sm:table-cell">
                  {member.invited_email}
                </TableCell>
                <TableCell data-label="Teléfono" className="text-muted-foreground hidden lg:table-cell">
                  {member.profile?.phone_number ? (
                    <div className="flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {member.profile.phone_number}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                {showOrganization && (
                  <TableCell data-label="Organización" className="hidden md:table-cell">
                    <Badge variant="outline">{member.organization_name}</Badge>
                  </TableCell>
                )}
                <TableCell data-label="Estado">{getEntryStatusBadge(member.entryStatus)}</TableCell>
                <TableCell data-label="Solicitud" className="hidden sm:table-cell">{getStatusText(member.status)}</TableCell>
                <TableCell data-label="Fecha" className="text-muted-foreground hidden lg:table-cell">
                  {new Date(member.created_at).toLocaleDateString("es-AR")}
                </TableCell>
                {onRemove && (
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => onRemove(member.id)}
                      aria-label="Eliminar miembro"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-muted-foreground">
            Mostrando {(currentPage - 1) * PAGE_SIZE + 1}-{Math.min(currentPage * PAGE_SIZE, total)} de {total}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)} aria-label="Página anterior">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-sm font-medium">{currentPage} / {totalPages}</span>
            <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)} aria-label="Página siguiente">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
