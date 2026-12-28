import { Building2, ChevronRight, Loader2, Plus, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Organization } from "./shared";

interface Props {
  organizations: Organization[];
  isLoadingOrgs: boolean;
  selectedOrgId?: string;
  showAllEmployees: boolean;
  userId?: string;
  onSelectAll: () => void;
  onSelect: (organization: Organization) => void;
  onDelete: (id: string, name: string) => void;
  onCreate: () => void;
}

export function OrganizationPicker({ organizations, isLoadingOrgs, selectedOrgId, showAllEmployees, userId, onSelectAll, onSelect, onDelete, onCreate }: Props) {
  return (
    isLoadingOrgs ? (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    ) : organizations.length === 0 ? (
      <div className="text-center py-8 text-muted-foreground">
        <Building2 className="w-12 h-12 mx-auto mb-4 opacity-50" />
        <p>No tenés organizaciones</p>
        <p className="text-sm">Creá tu primera organización para comenzar</p>
        <Button 
          variant="outline" 
          className="mt-4"
          onClick={onCreate}
        >
          <Plus className="w-4 h-4" />
          Crear Organización
        </Button>
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* All Employees Card */}
        <button
          onClick={onSelectAll}
          className={`p-4 rounded-lg border text-left transition-all hover:border-accent/50 ${
            showAllEmployees 
              ? "border-accent bg-accent/5 ring-1 ring-accent" 
              : "border-border bg-card hover:bg-muted/50"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                showAllEmployees ? "bg-accent/20" : "bg-muted"
              }`}>
                <Users className={`w-5 h-5 ${
                  showAllEmployees ? "text-accent" : "text-muted-foreground"
                }`} />
              </div>
              <div>
                <p className="font-medium">Todos mis empleados</p>
                <p className="text-xs text-muted-foreground">
                  {organizations.reduce((acc, org) => acc + (org.member_count || 0), 0)} empleados en total
                </p>
              </div>
            </div>
            {showAllEmployees && (
              <ChevronRight className="w-4 h-4 text-accent" />
            )}
          </div>
        </button>

        {/* Organization Cards */}
        {organizations.map((org) => (
        <div
          key={org.id}
          className={`p-4 rounded-lg border text-left transition-all hover:border-primary/50 ${
            selectedOrgId === org.id && !showAllEmployees
              ? "border-primary bg-primary/5 ring-1 ring-primary" 
              : "border-border bg-card hover:bg-muted/50"
          }`}
        >
          <div className="flex items-center justify-between">
            <button
              onClick={() => onSelect(org)}
              className="flex items-center gap-3 flex-1 text-left"
            >
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                selectedOrgId === org.id && !showAllEmployees ? "bg-primary/20" : "bg-muted"
              }`}>
                <Building2 className={`w-5 h-5 ${
                  selectedOrgId === org.id && !showAllEmployees ? "text-primary" : "text-muted-foreground"
                }`} />
              </div>
              <div>
                <p className="font-medium">{org.name}</p>
                <p className="text-xs text-muted-foreground">
                  {org.member_count} {org.member_count === 1 ? "empleado" : "empleados"}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-2">
              {selectedOrgId === org.id && !showAllEmployees && (
                <ChevronRight className="w-4 h-4 text-primary" />
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(org.id, org.name);
                }}
                className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                title="Eliminar organización"
                aria-label="Eliminar organización"
                disabled={org.owner_id !== userId}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        ))}
      </div>
    )
  );
}
