import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { CRM_PLANS } from "@/lib/accountAccess";
import { adminClientReturnPath } from "@/lib/adminClientLink";
import logo from "@/assets/logo.png";

const emailSchema = z.string().email("Email inválido").max(255);
const passwordSchema = z.string().min(1, "Senha é obrigatória").max(100);
const nomeSchema = z.string().min(2, "Nome deve ter pelo menos 2 caracteres").max(100);

const Auth = ({ mode = "login" }: { mode?: "login" | "signup" }) => {
  const [isLogin, setIsLogin] = useState(mode === "login");
  const [confirmationSent, setConfirmationSent] = useState(false);
  useEffect(() => { setIsLogin(mode === "login"); setConfirmationSent(false); }, [mode]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [loading, setLoading] = useState(false);
  const { signIn, signUp, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = adminClientReturnPath(location.state?.returnTo);

  useEffect(() => {
    if (user) {
      navigate(returnTo, { replace: true });
    }
  }, [user, navigate, returnTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Validate inputs
      emailSchema.parse(email);
      passwordSchema.parse(password);
      if (!isLogin) {
        nomeSchema.parse(nome);
        z.string().min(8, "Use uma senha com pelo menos 8 caracteres").max(100).parse(password);
      }

      if (isLogin) {
        const { error } = await signIn(email, password);
        if (error) {
          if (error.message.includes("Invalid login credentials")) {
            toast.error("Email ou senha incorretos");
          } else {
            toast.error(error.message);
          }
        } else {
          toast.success("Login realizado com sucesso!");
          navigate(returnTo, { replace: true });
        }
      } else {
        const { error, needsEmailConfirmation } = await signUp(email, password, nome);
        if (error) {
          if (error.message.includes("User already registered")) {
            toast.error("Este email já está cadastrado. Tente fazer login.");
          } else {
            toast.error(error.message);
          }
        } else {
          if (needsEmailConfirmation) {
            setConfirmationSent(true);
          } else {
            toast.success("Conta criada! Seu teste grátis de 60 dias começou.");
            navigate(returnTo, { replace: true });
          }
        }
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast.error(error.errors[0].message);
      } else {
        toast.error(error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (confirmationSent) return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center space-y-4">
        <img src={logo} alt="CRM" className="mx-auto h-14 w-14 object-contain" />
        <h1 className="text-2xl font-semibold">Confirme seu e-mail</h1>
        <p className="text-sm text-muted-foreground">Enviamos as instruções de confirmação para {email}. Confira também a pasta de spam.</p>
        <p className="text-sm text-muted-foreground">Os 60 dias grátis começam após a confirmação do cadastro. Nenhum cartão é necessário e não há cobrança automática.</p>
        <Button onClick={() => { setConfirmationSent(false); setIsLogin(true); navigate("/auth"); }}>Voltar para o login</Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      {/* Background glow */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-gradient-glow pointer-events-none opacity-50" />

      <div className="w-full max-w-md">
        <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
          {/* Logo */}
          <div className="flex justify-center mb-8">
            <img src={logo} alt="Logo" className="h-16 object-contain" />
          </div>

          {/* Title */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-display font-bold text-foreground">
              {isLogin ? "Bem-vindo de volta!" : "Crie sua conta"}
            </h1>
            <p className="text-muted-foreground mt-2">
              {isLogin
                ? "Entre para acessar seu CRM"
                : "Experimente o CRM grátis por 60 dias"}
            </p>
          </div>

          {!isLogin && <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
            <p className="text-sm font-semibold text-primary">60 dias grátis, sem cartão</p>
            <p className="text-xs text-muted-foreground">Depois do teste, fale com a equipe se quiser continuar. Sem cobrança automática.</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {CRM_PLANS.map((plan) => <p key={plan.id}><strong>{plan.price}</strong> por {plan.period}</p>)}
            </div>
          </div>}
          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div className="space-y-2">
                <Label htmlFor="nome">Nome</Label>
                <Input
                  id="nome"
                  type="text"
                  placeholder="Seu nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="bg-muted border-border"
                  required
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-muted border-border"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-muted border-border"
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-gradient-primary hover:opacity-90 text-primary-foreground shadow-glow"
              disabled={loading}
            >
              {loading ? "Carregando..." : isLogin ? "Entrar" : "Começar meu teste grátis"}
            </Button>
          </form>

          {!isLogin && (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Ao criar a conta, você concorda com os{" "}
              <a href="/termos" target="_blank" rel="noreferrer" className="text-primary underline">Termos de Uso e a Política de Privacidade</a>.
            </p>
          )}

          {/* Toggle */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => navigate(isLogin ? "/cadastro" : "/auth")}
              className="text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              {isLogin
                ? "Não tem conta? Cadastre-se"
                : "Já tem conta? Faça login"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;
