import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Service } from "@/hooks/useServices";

const m = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), upload: vi.fn(), error: vi.fn() }));
vi.mock("@/hooks/useServices", () => ({
  useCreateService: () => ({ mutateAsync: m.create }),
  useUpdateService: () => ({ mutateAsync: m.update }),
}));
vi.mock("@/lib/imageOptimize", () => ({ toWhatsappJpeg: async () => new Blob(["x"], { type: "image/jpeg" }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ upload: m.upload, getPublicUrl: () => ({ data: { publicUrl: "https://storage/nova.jpg" } }) }) } },
}));
vi.mock("sonner", () => ({ toast: { error: m.error, info: vi.fn() } }));

import ServiceModal from "@/components/ServiceModal";

const service = {
  id: "s1", user_id: "u1", nome: "Totem", categoria: "Cabines", descricao: "Imprime na hora", valor_base: 1200, custo_interno: null,
  unidade_cobranca: "evento", duracao_horas: 3, ativo: true, created_at: "", updated_at: "",
  fotos: ["https://storage/a.jpg"], precos: [{ horas: 4, valor: 1450 }],
} satisfies Service;

const open = (props: Partial<React.ComponentProps<typeof ServiceModal>> = {}) => {
  const onOpenChange = vi.fn();
  render(<TooltipProvider><ServiceModal open onOpenChange={onOpenChange} {...props} /></TooltipProvider>);
  return onOpenChange;
};
const pickPhoto = () => fireEvent.change(document.getElementById("service-fotos")!, {
  target: { files: [new File(["x"], "foto.png", { type: "image/png" })] },
});

describe("cadastro de produto", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.upload.mockResolvedValue({ error: null });
    URL.createObjectURL = () => "blob:previa";
    URL.revokeObjectURL = () => undefined;
  });

  it("cria com foto, informações e valores por duração", async () => {
    m.create.mockResolvedValue({ id: "novo" });
    const onCreated = vi.fn();
    const onOpenChange = open({ onCreated });
    pickPhoto();
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Espelho" } });
    fireEvent.change(screen.getByLabelText(/Informações/), { target: { value: "Moldura iluminada" } });
    fireEvent.change(screen.getByLabelText("Valor (R$) *"), { target: { value: "1000" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar duração" }));
    fireEvent.change(screen.getByLabelText("Duração em horas *"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Valor total (R$) *"), { target: { value: "1450" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({
      nome: "Espelho", descricao: "Moldura iluminada", valor_base: 1000,
      fotos: ["https://storage/nova.jpg"], precos: [{ horas: 4, valor: 1450 }],
    }));
    expect(onCreated).toHaveBeenCalledWith({ id: "novo" });
  });

  it("ao editar, mantém o que já estava salvo e não reenvia a foto antiga", async () => {
    m.update.mockResolvedValue({});
    const onOpenChange = open({ service });
    pickPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(m.upload).toHaveBeenCalledTimes(1);
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({
      id: "s1", categoria: "Cabines", descricao: "Imprime na hora", precos: [{ horas: 4, valor: 1450 }],
      fotos: ["https://storage/a.jpg", "https://storage/nova.jpg"],
    }));
  });

  it("não salva nem fecha se a foto falhar", async () => {
    m.upload.mockResolvedValue({ error: new Error("falhou") });
    const onOpenChange = open({ service });
    pickPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(m.error).toHaveBeenCalled());
    expect(m.update).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
