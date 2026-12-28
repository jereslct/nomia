import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Check, ChevronsUpDown } from "lucide-react";
import type { EmployeeComboboxProps } from "./shared";

export const EmployeeCombobox = ({ employees, value, onValueChange }: EmployeeComboboxProps) => {
  const [open, setOpen] = useState(false);
  const selectedName = value === "all" ? "Todos" : employees.find((e) => e.id === value)?.name ?? "Todos";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-label={`Empleado: ${selectedName}`}
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">{selectedName}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar empleado..." />
          <CommandList>
            <CommandEmpty>Sin resultados</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="all"
                onSelect={() => { onValueChange("all"); setOpen(false); }}
              >
                <Check className={`mr-2 h-4 w-4 ${value === "all" ? "opacity-100" : "opacity-0"}`} />
                Todos
              </CommandItem>
              {employees.map((e) => (
                <CommandItem
                  key={e.id}
                  value={e.name}
                  onSelect={() => { onValueChange(e.id); setOpen(false); }}
                >
                  <Check className={`mr-2 h-4 w-4 ${value === e.id ? "opacity-100" : "opacity-0"}`} />
                  {e.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
