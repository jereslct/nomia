import { FieldError, fieldA11y } from "@/components/FieldError";
import { Seo } from "@/components/Seo";
import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  ArrowLeft,
  Camera,
  Loader2,
  Save,
  User,
  Check,
  X,
  Shield,
  ShieldCheck,
  Briefcase,
  KeyRound,
  CheckCircle,
  AlertCircle,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { ROUTES } from "@/lib/routes";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import ReactCrop, { Crop, PixelCrop, centerCrop, makeAspectCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";

function centerAspectCrop(
  mediaWidth: number,
  mediaHeight: number,
  aspect: number
) {
  return centerCrop(
    makeAspectCrop(
      {
        unit: "%",
        width: 90,
      },
      aspect,
      mediaWidth,
      mediaHeight
    ),
    mediaWidth,
    mediaHeight
  );
}

const Profile = () => {
  const navigate = useNavigate();
  const { user, profile, role, loading, signOut } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Account deletion (Apple 5.1.1(v) parity)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  // Cropping state
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();

  useEffect(() => {
    if (!loading && !user) {
      navigate(ROUTES.ACCESO);
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setAvatarUrl(profile.avatar_url || null);
    }
  }, [profile]);

  // Fetch phone_number separately since it's not in the profile interface yet
  useEffect(() => {
    const fetchPhone = async () => {
      if (!user) return;
      const { data } = await supabase
        .from("profiles")
        .select("phone_number")
        .eq("user_id", user.id)
        .single();
      if (data?.phone_number) {
        setPhoneNumber(data.phone_number);
      }
    };
    fetchPhone();
  }, [user]);

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    // Reset input so the same file can be selected again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Error",
        description: "Por favor selecciona una imagen válida.",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Error",
        description: "La imagen debe ser menor a 5MB.",
        variant: "destructive",
      });
      return;
    }

    // Read file and open crop dialog
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setImageSrc(result);
      setCropDialogOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setCrop(centerAspectCrop(width, height, 1));
  }, []);

  const getCroppedImg = useCallback((): Promise<string> => {
    return new Promise((resolve, reject) => {
      const image = imgRef.current;
      if (!image || !completedCrop) {
        reject(new Error("No image or crop"));
        return;
      }

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No canvas context"));
        return;
      }

      const scaleX = image.naturalWidth / image.width;
      const scaleY = image.naturalHeight / image.height;

      // Set output size (max 400px for avatar)
      const outputSize = 400;
      canvas.width = outputSize;
      canvas.height = outputSize;

      ctx.drawImage(
        image,
        completedCrop.x * scaleX,
        completedCrop.y * scaleY,
        completedCrop.width * scaleX,
        completedCrop.height * scaleY,
        0,
        0,
        outputSize,
        outputSize
      );

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Canvas is empty"));
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            resolve(reader.result as string);
          };
          reader.readAsDataURL(blob);
        },
        "image/jpeg",
        0.9
      );
    });
  }, [completedCrop]);

  const handleCropConfirm = async () => {
    if (!user || !completedCrop) return;

    setIsUploadingAvatar(true);

    try {
      const croppedBase64 = await getCroppedImg();

      // Update avatar in database
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: croppedBase64 })
        .eq("user_id", user.id);

      if (error) throw error;

      setAvatarUrl(croppedBase64);
      setCropDialogOpen(false);
      setImageSrc(null);
      toast({
        title: "Avatar actualizado",
        description: "Tu foto de perfil ha sido actualizada.",
      });
    } catch (error) {
      console.error("Error uploading avatar:", error);
      toast({
        title: "Error",
        description: "No se pudo actualizar la foto.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleCropCancel = () => {
    setCropDialogOpen(false);
    setImageSrc(null);
    setCrop(undefined);
    setCompletedCrop(undefined);
  };

  const handleChangePassword = async () => {
    setPasswordError("");
    if (newPassword.length < 6) {
      setPasswordError("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Las contraseñas no coinciden");
      return;
    }
    setIsChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast({ title: "Contraseña actualizada", description: "Tu contraseña ha sido cambiada exitosamente." });
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "No se pudo cambiar la contraseña.";
      toast({ title: "Error", description: message, variant: "destructive" });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmation.trim().toUpperCase() !== "ELIMINAR") return;
    setIsDeletingAccount(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-own-account", {
        body: { confirmation: "ELIMINAR" },
      });
      if (error || !data?.success) {
        const message =
          (data as { error?: string } | null)?.error ||
          error?.message ||
          "No se pudo eliminar tu cuenta.";
        throw new Error(message);
      }
      await signOut();
      toast({
        title: "Cuenta eliminada",
        description: "Tu cuenta y datos de acceso fueron eliminados permanentemente.",
      });
      navigate(ROUTES.HOME);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "No se pudo eliminar la cuenta.";
      toast({ title: "No se pudo eliminar", description: message, variant: "destructive" });
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;

    setIsSaving(true);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone_number: phoneNumber.trim() || null,
        })
        .eq("user_id", user.id);

      if (error) throw error;

      toast({
        title: "Perfil actualizado",
        description: "Tus datos han sido guardados correctamente.",
      });
    } catch (error) {
      console.error("Error updating profile:", error);
      toast({
        title: "Error",
        description: "No se pudo guardar el perfil.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
    <Seo title="Mi perfil — Nomia" description="Gestioná tu perfil y datos personales." path="/perfil" noindex />
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="container mx-auto px-4 h-16 flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild aria-label="Volver" className="lg:hidden">
            <Link to={ROUTES.PANEL}>
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <h1 className="font-bold text-lg">Mi Perfil</h1>
            <p className="text-xs text-muted-foreground">Editá tu información personal</p>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-lg space-y-6">
        <Card className="glass-card">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <div className="relative group">
                <Avatar className="w-24 h-24 border-4 border-background shadow-lg">
                  <AvatarImage src={avatarUrl || undefined} alt={fullName} className="object-cover" />
                  <AvatarFallback className="text-2xl bg-primary/10 text-primary">
                    {fullName ? getInitials(fullName) : <User className="w-8 h-8" />}
                  </AvatarFallback>
                </Avatar>
                <button
                  type="button"
                  onClick={handleAvatarClick}
                  disabled={isUploadingAvatar}
                  aria-label="Cambiar foto de perfil"
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {isUploadingAvatar ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>
            <CardTitle className="flex items-center justify-center gap-2">
              Información Personal
              {role && (
                <Badge variant={role === "admin" ? "default" : "secondary"} className="ml-1">
                  {role === "admin" ? (
                    <><Shield className="w-3 h-3 mr-1" /> Admin</>
                  ) : (
                    <><Briefcase className="w-3 h-3 mr-1" /> Empleado</>
                  )}
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              Actualiza tu nombre, foto y número de teléfono
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                value={user.email || ""}
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                El correo no puede ser modificado
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="fullName">Nombre completo</Label>
              <Input
                id="fullName"
                type="text"
                placeholder="Tu nombre completo"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono (opcional)</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="+54 9 11 1234-5678"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>

            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="w-full mt-6"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Guardar cambios
                </>
              )}
            </Button>
          </CardContent>
        </Card>
        {/* Email Verification */}
        <Card className="glass-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              {user.email_confirmed_at ? (
                <>
                  <CheckCircle className="w-5 h-5 text-success shrink-0" />
                  <div>
                    <p className="text-sm font-medium">Correo verificado</p>
                    <p className="text-xs text-muted-foreground">Tu cuenta está verificada</p>
                  </div>
                </>
              ) : (
                <>
                  <AlertCircle className="w-5 h-5 text-warning shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-warning">Correo no verificado</p>
                    <p className="text-xs text-muted-foreground">Revisá tu bandeja de entrada para verificar tu correo</p>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Password Change */}
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <KeyRound className="w-5 h-5" />
              Cambiar Contraseña
            </CardTitle>
            <CardDescription>Actualiza tu contraseña de acceso</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword">Nueva contraseña</Label>
              <Input
                id="newPassword"
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                {...fieldA11y("password", passwordError)}
                onChange={(e) => { setNewPassword(e.target.value); setPasswordError(""); }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Repite la nueva contraseña"
                value={confirmPassword}
                {...fieldA11y("password", passwordError)}
                onChange={(e) => { setConfirmPassword(e.target.value); setPasswordError(""); }}
              />
            </div>
            <FieldError id="password" message={passwordError} />
            <Button onClick={handleChangePassword} disabled={isChangingPassword || !newPassword || !confirmPassword} variant="outline" className="w-full">
              {isChangingPassword ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Cambiando...</> : <><KeyRound className="w-4 h-4 mr-2" /> Cambiar Contraseña</>}
            </Button>
          </CardContent>
        </Card>

        {/* Privacy & Law 25.326 Card (No billing info ever shown to employees) */}
        <Card className="glass-card mt-6">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-success" />
              Tu privacidad en Nomia (Ley 25.326)
            </CardTitle>
            <CardDescription>
              Transparencia total sobre qué datos se registran cuando fichás
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4 p-3 rounded-xl bg-muted/50">
              <div>
                <p className="font-medium">Ubicación GPS</p>
                <p className="text-xs text-muted-foreground">
                  Solo puntual durante 1 segundo al escanear un Cartel QR. Cero rastreo 24/7 en segundo plano.
                </p>
              </div>
              <Badge variant="outline" className="bg-success/10 text-success border-success/30 shrink-0">
                Solo al fichar
              </Badge>
            </div>
            <div className="flex items-start justify-between gap-4 p-3 rounded-xl bg-muted/50">
              <div>
                <p className="font-medium">Micrófono y audio</p>
                <p className="text-xs text-muted-foreground">
                  Nunca se solicita ni se graba audio en ningún momento.
                </p>
              </div>
              <Badge variant="outline" className="shrink-0">
                Desactivado
              </Badge>
            </div>
            <div className="flex items-start justify-between gap-4 p-3 rounded-xl bg-muted/50">
              <div>
                <p className="font-medium">Tus horas y comprobantes</p>
                <p className="text-xs text-muted-foreground">
                  Tenés acceso permanente a tu historial, horas extras, recibos, vacaciones y certificados.
                </p>
              </div>
              <Link to={ROUTES.HISTORIAL} className="shrink-0">
                <Button variant="outline" size="sm" className="h-7 text-xs">Ver horas</Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Danger Zone: Permanent Account Deletion (Apple 5.1.1(v) / Ley 25.326) */}
        <Card className="border-destructive/40 bg-destructive/5 mt-6">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2 text-destructive">
              <Trash2 className="w-5 h-5" />
              Eliminar mi cuenta
            </CardTitle>
            <CardDescription>
              Elimina permanentemente tu acceso y tus datos personales de perfil en Nomia. Esta acción no se puede deshacer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="destructive"
              onClick={() => {
                setDeleteConfirmation("");
                setDeleteDialogOpen(true);
              }}
              className="w-full"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Eliminar mi cuenta definitivamente
            </Button>
          </CardContent>
        </Card>
      </main>

      {/* Account Deletion Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">Confirmar eliminación de cuenta</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm text-muted-foreground">
            <p>
              Esta acción elimina tu cuenta de usuario de forma irreversible. Si sos titular de una organización con empleados activos, primero desvinculá al equipo.
            </p>
            <div className="space-y-2">
              <Label htmlFor="deleteConfirmInput">
                Escribí <strong className="text-foreground">ELIMINAR</strong> para confirmar
              </Label>
              <Input
                id="deleteConfirmInput"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                placeholder="ELIMINAR"
                autoComplete="off"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={isDeletingAccount}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={isDeletingAccount || deleteConfirmation.trim().toUpperCase() !== "ELIMINAR"}
            >
              {isDeletingAccount ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Eliminando...</>
              ) : (
                "Eliminar definitivamente"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Crop Dialog */}
      <Dialog open={cropDialogOpen} onOpenChange={setCropDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Recortar imagen</DialogTitle>
          </DialogHeader>
          <div className="flex justify-center py-4">
            {imageSrc && (
              <ReactCrop
                crop={crop}
                onChange={(_, percentCrop) => setCrop(percentCrop)}
                onComplete={(c) => setCompletedCrop(c)}
                aspect={1}
                circularCrop
                className="max-h-[400px]"
              >
                <img
                  ref={imgRef}
                  alt="Vista previa del recorte"
                  src={imageSrc}
                  onLoad={onImageLoad}
                  className="max-h-[400px] w-auto"
                />
              </ReactCrop>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={handleCropCancel}
              disabled={isUploadingAvatar}
            >
              <X className="w-4 h-4 mr-2" />
              Cancelar
            </Button>
            <Button
              onClick={handleCropConfirm}
              disabled={isUploadingAvatar || !completedCrop}
            >
              {isUploadingAvatar ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Check className="w-4 h-4 mr-2" />
              )}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Profile;
