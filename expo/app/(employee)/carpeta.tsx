import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/authContext";
import { countWeekdaysInclusive } from "@/lib/laborSummary";
import { SectionTabs, StatusBadge, TOUCH } from "@/components/ui";
import { absenceTypeLabel, formatDate, statusLabel } from "@/lib/labels";
import { ActionButton, EmptyState, ErrorState, Field, functionErrorMessage, LoadingList, Notice, type NoticeMessage } from "@/components/feedback";
import { theme } from "@/lib/theme";

type Section = "recibos" | "vacaciones" | "faltas" | "legajo";

type PayStubRow = {
  id: string;
  period_month: number;
  period_year: number;
  file_name: string;
  file_url: string;
  downloaded_at: string | null;
};

type VacationRow = {
  id: string;
  start_date: string;
  end_date: string;
  days_count: number;
  status: string;
  reason: string | null;
};

type AbsenceRow = {
  id: string;
  date: string;
  type: string;
  status: string;
  justification: string | null;
  certificate_url: string | null;
};

type DocumentRow = {
  id: string;
  title: string;
  document_type: string;
  status: string;
  file_url: string;
};

function toStoragePath(value: string): string {
  if (!value.startsWith("http")) return value;
  const idx = value.indexOf("/object/");
  if (idx === -1) return value;
  const tail = value.slice(idx).split("/").slice(4).join("/");
  return decodeURIComponent(tail.split("?")[0]);
}

export default function CarpetaScreen() {
  const { user, organizationId } = useAuth();
  const [section, setSection] = useState<Section>("recibos");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [stubs, setStubs] = useState<PayStubRow[]>([]);
  const [vacations, setVacations] = useState<VacationRow[]>([]);
  const [balance, setBalance] = useState<{ total: number; used: number } | null>(null);
  const [absences, setAbsences] = useState<AbsenceRow[]>([]);
  const [docs, setDocs] = useState<DocumentRow[]>([]);

  const [vacStart, setVacStart] = useState("");
  const [vacEnd, setVacEnd] = useState("");
  const [vacReason, setVacReason] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [dateErrors, setDateErrors] = useState<{ start?: string; end?: string }>({});
  const [vacNotice, setVacNotice] = useState<NoticeMessage>(null);
  const [docNotice, setDocNotice] = useState<NoticeMessage>(null);

  const loadAll = useCallback(async () => {
    if (!user || !organizationId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const year = new Date().getFullYear();
      const [sRes, vRes, bRes, aRes, dRes] = await Promise.all([
        supabase
          .from("pay_stubs")
          .select("id, period_month, period_year, file_name, file_url, downloaded_at")
          .eq("organization_id", organizationId)
          .eq("user_id", user.id)
          .order("period_year", { ascending: false })
          .order("period_month", { ascending: false }),
        supabase
          .from("vacation_requests")
          .select("id, start_date, end_date, days_count, status, reason")
          .eq("organization_id", organizationId)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("vacation_balances")
          .select("total_days, used_days")
          .eq("organization_id", organizationId)
          .eq("user_id", user.id)
          .eq("year", year)
          .maybeSingle(),
        supabase
          .from("absences")
          .select("id, date, type, status, justification, certificate_url")
          .eq("organization_id", organizationId)
          .eq("user_id", user.id)
          .order("date", { ascending: false }),
        supabase
          .from("employee_documents")
          .select("id, title, document_type, status, file_url")
          .eq("organization_id", organizationId)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
      ]);

      const failed = [sRes, vRes, bRes, aRes, dRes].some((res) => res.error);
      setLoadError(failed);
      if (failed) return;

      setStubs((sRes.data as PayStubRow[] | null) ?? []);
      setVacations((vRes.data as VacationRow[] | null) ?? []);
      if (bRes.data) {
        setBalance({ total: Number(bRes.data.total_days), used: Number(bRes.data.used_days) });
      }
      setAbsences((aRes.data as AbsenceRow[] | null) ?? []);
      setDocs((dRes.data as DocumentRow[] | null) ?? []);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, organizationId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openStub = async (stub: PayStubRow) => {
    const path = toStoragePath(stub.file_url);
    const { data, error } = await supabase.storage.from("pay-stubs").createSignedUrl(path, 120);
    if (error || !data?.signedUrl) {
      Alert.alert("Error", "No se pudo abrir el recibo.");
      return;
    }
    await supabase
      .from("pay_stubs")
      .update({ downloaded_at: new Date().toISOString() })
      .eq("id", stub.id);
    await Linking.openURL(data.signedUrl);
    loadAll();
  };

  const requestVacation = async () => {
    if (!user || !organizationId) return;
    const days = countWeekdaysInclusive(vacStart.trim(), vacEnd.trim());
    if (days <= 0) {
      const valid = (value: string) => Number.isFinite(new Date(`${value.trim()}T12:00:00Z`).getTime());
      const format = "Escribí la fecha así: 2027-01-15.";
      setVacNotice(null);
      setDateErrors(
        !valid(vacStart) || !valid(vacEnd)
          ? { start: valid(vacStart) ? undefined : format, end: valid(vacEnd) ? undefined : format }
          : { end: "Tiene que ser posterior al inicio e incluir algún día de lunes a viernes." },
      );
      return;
    }
    setDateErrors({});
    setVacNotice(null);
    setBusy(true);
    try {
      const { error } = await supabase.from("vacation_requests").insert({
        organization_id: organizationId,
        user_id: user.id,
        start_date: vacStart.trim(),
        end_date: vacEnd.trim(),
        days_count: days,
        reason: vacReason.trim() || null,
        status: "pending",
      });
      if (error) {
        setVacNotice({ tone: "error", text: `No se pudo enviar. ${error.message}` });
        return;
      }
      setVacStart("");
      setVacEnd("");
      setVacReason("");
      setVacNotice({ tone: "success", text: `Solicitud enviada: ${days} día(s) hábiles.` });
      loadAll();
    } finally {
      setBusy(false);
    }
  };

  const cancelVacation = async (id: string) => {
    const { error } = await supabase
      .from("vacation_requests")
      .update({ status: "cancelled" })
      .eq("id", id);
    if (error) Alert.alert("Error", error.message);
    else loadAll();
  };

  const uploadDocument = async (bucket: "employee-documents" | "absence-certificates", absenceId?: string) => {
    if (!user || !organizationId) return;
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];

    setDocNotice(null);
    setBusy(true);
    try {
      const form = new FormData();
      form.append("bucket", bucket);
      form.append("organization_id", organizationId);
      form.append("user_id", user.id);
      form.append("file", {
        uri: asset.uri,
        name: asset.name ?? "documento.pdf",
        type: asset.mimeType ?? "application/pdf",
      } as unknown as Blob);

      const { data, error } = await supabase.functions.invoke("upload-hr-file", {
        body: form,
      });

      const path = (data as { path?: string; error?: string } | null)?.path;
      if (error || !path) {
        const text = `No se pudo subir. ${await functionErrorMessage(data, error)}`;
        if (absenceId) Alert.alert("No se pudo subir", text);
        else setDocNotice({ tone: "error", text });
        return;
      }

      if (bucket === "absence-certificates" && absenceId) {
        const { error: linkError } = await supabase
          .from("absences")
          .update({
            certificate_url: path,
            certificate_file_name: asset.name ?? "certificado",
            justification: "Certificado adjuntado desde la app móvil",
            status: "pending",
          })
          .eq("id", absenceId);
        if (linkError) {
          Alert.alert("No se pudo adjuntar", linkError.message);
          return;
        }
        Alert.alert("Archivo subido", "Quedó disponible para revisión de RRHH.");
      } else {
        const { error: insertError } = await supabase.from("employee_documents").insert({
          organization_id: organizationId,
          user_id: user.id,
          uploaded_by: user.id,
          title: docTitle.trim() || asset.name || "Documento",
          document_type: "other",
          file_url: path,
          file_name: asset.name ?? "documento",
          file_size: asset.size ?? 0,
          status: "pending",
        });
        if (insertError) {
          setDocNotice({ tone: "error", text: `No se pudo guardar. ${insertError.message}` });
          return;
        }
        setDocTitle("");
        setDocNotice({ tone: "success", text: "Archivo subido. Quedó para revisión de RRHH." });
      }

      loadAll();
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: Section; label: string }[] = [
    { id: "recibos", label: "Recibos" },
    { id: "vacaciones", label: "Vacaciones" },
    { id: "faltas", label: "Faltas" },
    { id: "legajo", label: "Legajo" },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll();
            }}
            tintColor={theme.primary}
          />
        }
      >
        <Text role="heading" style={styles.title}>Mi Carpeta</Text>
        <SectionTabs label="Secciones de mi carpeta" tabs={tabs} value={section} onChange={setSection} />

        {loading ? (
          <LoadingList />
        ) : loadError ? (
          <ErrorState
            onRetry={() => {
              setLoading(true);
              loadAll();
            }}
          />
        ) : section === "recibos" ? (
          <View style={styles.list}>
            {stubs.length === 0 ? (
              <EmptyState text="No tenés recibos de sueldo cargados todavía." />
            ) : (
              stubs.map((s) => (
                <Pressable accessibilityRole="button" key={s.id} style={styles.card} onPress={() => openStub(s)}>
                  <Ionicons aria-hidden name="document-text-outline" size={24} color={theme.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      Período {String(s.period_month).padStart(2, "0")}/{s.period_year}
                    </Text>
                    <Text style={styles.cardMeta}>
                      {s.file_name} · {s.downloaded_at ? "Visto" : "Sin abrir"}
                    </Text>
                  </View>
                  <Ionicons aria-hidden name="open-outline" size={18} color={theme.muted} />
                </Pressable>
              ))
            )}
          </View>
        ) : section === "vacaciones" ? (
          <View style={styles.list}>
            {balance ? (
              <View style={styles.balanceCard}>
                <Text style={styles.balanceLabel}>Saldo disponible {new Date().getFullYear()}</Text>
                <Text style={styles.balanceVal}>
                  {Math.max(0, balance.total - balance.used)} días
                </Text>
                <Text style={styles.cardMeta}>
                  Usados: {balance.used} / Total: {balance.total}
                </Text>
              </View>
            ) : null}

            <View style={styles.formCard}>
              <Text role="heading" style={styles.formTitle}>Nueva solicitud</Text>
              <Field
                style={styles.input}
                placeholder="Inicio (AAAA-MM-DD)"
                aria-label="Fecha de inicio, año-mes-día"
                value={vacStart}
                onChangeText={setVacStart}
                error={dateErrors.start}
              />
              <Field
                style={styles.input}
                placeholder="Fin (AAAA-MM-DD)"
                aria-label="Fecha de fin, año-mes-día"
                value={vacEnd}
                onChangeText={setVacEnd}
                error={dateErrors.end}
              />
              <Field
                style={styles.input}
                placeholder="Motivo (opcional)"
                aria-label="Motivo, opcional"
                value={vacReason}
                onChangeText={setVacReason}
              />
              <ActionButton
                style={styles.btn}
                onPress={requestVacation}
                disabled={busy}
                label="Enviar solicitud"
                textStyle={styles.btnText}
              />
              <Notice notice={vacNotice} />
            </View>

            {vacations.length === 0 ? <EmptyState text="Todavía no pediste vacaciones." /> : null}

            {vacations.map((v) => (
              <View key={v.id} style={styles.card}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>
                    {formatDate(v.start_date)} al {formatDate(v.end_date)} ({v.days_count} días)
                  </Text>
                  <StatusBadge status={v.status} />
                </View>
                {v.status === "pending" ? (
                  <ActionButton
                    aria-label={`Cancelar la solicitud del ${formatDate(v.start_date)}`}
                    style={styles.cancelBtn}
                    onPress={() => cancelVacation(v.id)}
                    label="Cancelar"
                    textStyle={styles.cancelText}
                  />
                ) : null}
              </View>
            ))}
          </View>
        ) : section === "faltas" ? (
          <View style={styles.list}>
            {absences.length === 0 ? (
              <EmptyState text="No registrás ausencias." />
            ) : (
              absences.map((a) => (
                <View key={a.id} style={styles.card}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {formatDate(a.date)} · {absenceTypeLabel(a.type)}
                    </Text>
                    <Text style={styles.cardMeta}>
                      Estado: {statusLabel(a.status)} {a.certificate_url ? "· Con certificado" : ""}
                    </Text>
                  </View>
                  <ActionButton
                    style={styles.smallBtn}
                    aria-label={`Adjuntar certificado a la falta del ${formatDate(a.date)}`}
                    onPress={() => uploadDocument("absence-certificates", a.id)}
                    disabled={busy}
                    label="Adjuntar"
                    textStyle={styles.smallBtnText}
                  />
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={styles.list}>
            <View style={styles.formCard}>
              <Text role="heading" style={styles.formTitle}>Subir documento a mi legajo</Text>
              <Field
                style={styles.input}
                placeholder="Título (ej. DNI frente, Alta AFIP)"
                aria-label="Título del documento"
                value={docTitle}
                onChangeText={setDocTitle}
              />
              <ActionButton
                style={styles.btn}
                onPress={() => uploadDocument("employee-documents")}
                disabled={busy}
                label="Elegir archivo y subir"
                textStyle={styles.btnText}
              />
              <Notice notice={docNotice} />
            </View>

            {docs.length === 0 ? <EmptyState text="Todavía no subiste documentos." /> : null}

            {docs.map((d) => (
              <View key={d.id} style={styles.card}>
                <Ionicons aria-hidden name="folder-outline" size={22} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{d.title}</Text>
                  <StatusBadge status={d.status} />
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  scroll: { padding: 18, gap: 14 },
  title: { color: theme.text, fontSize: 24, fontWeight: "800" },
  list: { gap: 10 },
  cancelText: { color: theme.danger, fontWeight: "700", fontSize: 13 },
  cancelBtn: { minHeight: TOUCH, justifyContent: "center", paddingHorizontal: 12 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
  },
  cardTitle: { color: theme.text, fontSize: 14, fontWeight: "700" },
  cardMeta: { color: theme.muted, fontSize: 12, marginTop: 2 },
  balanceCard: {
    backgroundColor: theme.primarySoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.primary,
    padding: 14,
  },
  balanceLabel: { color: theme.primary, fontSize: 12, fontWeight: "700" },
  balanceVal: { color: theme.text, fontSize: 26, fontWeight: "800", marginTop: 2 },
  formCard: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 8,
  },
  formTitle: { color: theme.text, fontSize: 14, fontWeight: "700" },
  input: {
    minHeight: TOUCH,
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  btn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  btnText: { color: theme.onPrimary, fontWeight: "700", fontSize: 14 },
  smallBtn: {
    minHeight: TOUCH,
    justifyContent: "center",
    backgroundColor: theme.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  smallBtnText: { color: theme.primary, fontWeight: "700", fontSize: 12 },
});
