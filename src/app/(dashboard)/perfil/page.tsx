import { redirect } from "next/navigation";

/** O perfil agora é uma parte das Configurações; o endereço antigo leva até lá. */
export default function PerfilPage() {
  redirect("/configuracoes?parte=perfil");
}
