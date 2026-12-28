import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { type NamedLaborSummary } from "@/lib/laborDocumentGenerators";
import { Printer, Scale } from "lucide-react";
import type { AttendanceRecord, EmployeeReport } from "./shared";

interface Props {
  filteredRecords: AttendanceRecord[];
  employeeReports: EmployeeReport[];
  lctSummaries: NamedLaborSummary[];
  handleExportSummaryCSV: () => void;
  handleExportSummaryExcel: () => void;
  handleExportDetailCSV: () => void;
  handleExportDetailExcel: () => void;
  handleExportCompleteExcel: () => void;
  handleExportBejerman: () => void;
  handlePrintMonthlyPdf: () => void;
  handlePrintCircular: () => void;
}

export function ExportMenu({ filteredRecords, employeeReports, lctSummaries, handleExportSummaryCSV, handleExportSummaryExcel, handleExportDetailCSV, handleExportDetailExcel, handleExportCompleteExcel, handleExportBejerman, handlePrintMonthlyPdf, handlePrintCircular }: Props) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label="Exportar" variant="outline" size="sm" disabled={filteredRecords.length === 0}>
            <Download className="w-4 h-4 sm:mr-2" />
            <span className="hidden sm:inline">Exportar</span>
            <ChevronDown className="w-3.5 h-3.5 ml-1.5 hidden sm:inline" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Resumen por empleado</DropdownMenuLabel>
          <DropdownMenuItem onClick={handleExportSummaryCSV} disabled={employeeReports.length === 0}>
            <FileText className="w-4 h-4 mr-2" />
            Resumen CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleExportSummaryExcel} disabled={employeeReports.length === 0}>
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Resumen Excel
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Registros detallados</DropdownMenuLabel>
          <DropdownMenuItem onClick={handleExportDetailCSV}>
            <FileText className="w-4 h-4 mr-2" />
            Detalle CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleExportDetailExcel}>
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Detalle Excel
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleExportCompleteExcel}>
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Reporte completo (Excel)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Liquidación Laboral AR</DropdownMenuLabel>
          <DropdownMenuItem onClick={handleExportBejerman} disabled={lctSummaries.length === 0}>
            <Scale className="w-4 h-4 mr-2" />
            Excel Contable (Bejerman)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handlePrintMonthlyPdf} disabled={lctSummaries.length === 0}>
            <Printer className="w-4 h-4 mr-2" />
            PDF mensual firmable
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handlePrintCircular}>
            <FileText className="w-4 h-4 mr-2" />
            Circular Art. 71 LCT
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
