import React, { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Loader2, Upload, X, FileText, Smartphone, Layers, FolderOpen } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { podeCriarEnvelope, categoriaEnvelopeDoUsuario, nomeDoUsuario } from "@/lib/permissoes";
import { signatarioRedirecionado } from "@/lib/redirecionamentoAssinatura";
import { naoPodeSerDestinatario, pessoasSignatarios, pessoasDestinatarios } from "@/lib/pessoasAssinatura";
import CapturaMobileDialog from "@/components/CapturaMobileDialog";
import DuplicidadeDialog from "@/components/DuplicidadeDialog";
import { splitPdfIfNeeded, pdfPossuiSenha } from "@/lib/pdfSplit";
import { verificarArquivosEnvelope } from "@/lib/verificarArquivosEnvelope";

export default function NovoDocumento() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lotes, setLotes] = useState([]);
  const [loteAtivo, setLoteAtivo] = useState(null);
  const [cadastros, setCadastros] = useState([]);
  const [capturaMobileOpen, setCapturaMobileOpen] = useState(false);
  const [showDuplicidade, setShowDuplicidade] = useState(false);
  const [pendDuplicidade, setPendDuplicidade] = useState(null);
  const [verificando, setVerificando] = useState(false);
  const [criandoDocumento, setCriandoDocumento] = useState(false);
  const [renomeando, setRenomeando] = useState(false);
  const [hashMap, setHashMap] = useState({});
  const [arquivosIndividuais, setArquivosIndividuais] = useState([]);
  const [uploadingIndividual, setUploadingIndividual] = useState(false);
  const fileInputRef = useRef(null);
  const individualInputRef = useRef(null);
  const submitEmAndamento = useRef(false);
  const [form, setForm] = useState({
    titulo: "",
    descricao: "",
    categoria: categoriaEnvelopeDoUsuario(user),
    destinatario_nome: "",
    destinatario_email: "",
    signatario_nome: "",
    signatario_email: "",
    signatario_cadastro_id: "",
    diretoria: "",
    unidade_negocio: "",
    data_limite: "",
  });

  const nomeOrigem = nomeDoUsuario(user);
  const ehLaryssa = nomeOrigem === "LARYSSA MATTOS";
  const criadorOrigem = !!signatarioRedirecionado(nomeOrigem);
  // O signatário fica travado no próprio usuário quando ele é signatário de origem
  // (Anderson, Ana, Matheus) ou tem perfil de signatário restrito (Laryssa).
  // Para os demais, o signatário é escolhido livremente e NUNCA muda ao trocar o destinatário.
  const signatarioFixo = criadorOrigem || ehLaryssa;
  useEffect(() => {
    base44.entities.Cadastro.list("-created_date", 200).then((cad) => {
      setCadastros(cad);
      // Laryssa não tem autonomia nem assinatura cadastrada: o signatário é sempre o destinatário
      // escolhido, então o campo só é preenchido ao escolher o destinatário.
      if (signatarioRedirecionado(nomeDoUsuario(user))) {
        const pessoa = cad.find((c) => (c.nome || "").trim().toUpperCase() === nomeDoUsuario(user));
        if (pessoa) setForm((f) => ({ ...f, signatario_nome: pessoa.nome.trim(), signatario_email: pessoa.email || "", signatario_cadastro_id: pessoa.id }));
      }
    });
  }, [user]);

  if (!podeCriarEnvelope(user)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6">
        <h1 className="text-xl font-heading">Acesso não autorizado</h1>
        <p className="text-sm text-muted-foreground text-center max-w-sm">Você não tem permissão para criar envelopes.</p>
        <Button asChild variant="outline"><Link to="/">Voltar</Link></Button>
      </div>
    );
  }

  const unidades = cadastros.filter((c) => c.tipo === "unidade");
  const diretorias = cadastros.filter((c) => c.tipo === "diretoria");

  const update = (k) => (e) => setForm((f) => {
    const next = { ...f, [k]: e.target.value };
    // Laryssa não é gestão: o signatário acompanha o destinatário, mesmo digitado manualmente.
    if (ehLaryssa && (k === "destinatario_nome" || k === "destinatario_email")) {
      next[k.replace("destinatario", "signatario")] = e.target.value;
    }
    return next;
  });

  const onSignatarioChange = (e) => {
    const c = cadastros.find((x) => x.id === e.target.value);
    setForm((f) => ({
      ...f,
      signatario_cadastro_id: e.target.value,
      signatario_nome: c ? c.nome : "",
      signatario_email: c && c.email ? c.email : "",
    }));
  };

  const onDestinatarioChange = (e) => {
    const c = cadastros.find((x) => x.id === e.target.value);
    setForm((f) => ({
      ...f,
      destinatario_nome: c ? c.nome : "",
      destinatario_email: c && c.email ? c.email : "",
      // Laryssa não é gestão: quem assina é o destinatário escolhido.
      ...(ehLaryssa ? { signatario_nome: c ? c.nome : "", signatario_email: c?.email || "", signatario_cadastro_id: c?.id || "" } : {}),
    }));
  };

  // Laryssa não é gestão: ela não pode escolher a si mesma como destinatário.
  const semLaryssa = (lista) => lista
    .filter((c) => !(ehLaryssa && (((c.email || "").toLowerCase() === (user?.email || "").toLowerCase() && !!c.email)
      || (c.nome || "").trim().toUpperCase() === "LARYSSA MATTOS")));
  // Rayane e Tamires seguem como signatárias; só não podem ser destinatárias.
  const pessoas = semLaryssa(pessoasSignatarios(cadastros));
  const destinatarios = semLaryssa(pessoasDestinatarios(cadastros));

  // Destinatário do envelope criado pela Laryssa já é a gestão que vai assinar.
  const dadosSignatario = (origem) => {
    if (!ehLaryssa) return origem;
    const c = cadastros.find((x) => (x.nome || "").trim().toUpperCase() === (origem.destinatario_nome || "").trim().toUpperCase());
    return {
      ...origem,
      signatario_nome: origem.destinatario_nome,
      signatario_email: origem.destinatario_email,
      signatario_cadastro_id: c?.id || "",
    };
  };

  // Envia os arquivos e devolve os que subiram. Um anexo com problema (ex.: vídeo grande)
  // não impede o envio dos demais; o motivo aparece no aviso.
  const subirArquivos = async (allFiles, origHashes) => {
    const resultados = await Promise.allSettled(allFiles.map((file) => base44.integrations.Core.UploadFile({ file })));
    const enviados = [];
    const falhas = [];
    resultados.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value?.file_url) enviados.push({ url: r.value.file_url, hash: origHashes[i] });
      else falhas.push(allFiles[i]?.name || "arquivo");
    });
    if (enviados.length) {
      setHashMap((prev) => {
        const next = { ...prev };
        enviados.forEach((e) => { next[e.url] = e.hash; });
        return next;
      });
    }
    return { urls: enviados.map((e) => e.url), falhas };
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      // Divide PDFs multipáginas em arquivos individuais antes do upload.
      // O hash é calculado sobre o arquivo ORIGINAL (estável entre envios), e não
      // sobre as páginas divididas (cujo conteúdo muda a cada rasterização).
      const allFiles = [];
      const origHashes = [];
      for (const file of files) {
        const origHash = await hashFile(file);
        const split = await splitPdfIfNeeded(file);
        split.forEach((s) => { allFiles.push(s); origHashes.push(origHash); });
      }
      const { urls, falhas } = await subirArquivos(allFiles, origHashes);
      if (loteAtivo !== null && urls.length) {
        setLotes((prev) => prev.map((l, i) => i === loteAtivo ? { ...l, arquivos: [...l.arquivos, ...urls] } : l));
      }
      toast({
        title: `${urls.length} arquivo(s) enviado(s)`,
        description: falhas.length ? `Não foi possível enviar: ${falhas.join(", ")}` : undefined,
        variant: falhas.length ? "destructive" : undefined,
      });
    } catch (error) {
      toast({ title: "Falha no envio", description: error?.message, variant: "destructive" });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const criarLote = () => {
    setLotes((prev) => [...prev, { nome: `Lote ${prev.length + 1}`, arquivos: [] }]);
    setLoteAtivo(lotes.length);
    toast({ title: `Lote ${lotes.length + 1} criado`, description: "Envie os arquivos deste lote abaixo" });
  };

  const removerLote = (index) => {
    setLotes((prev) => prev.filter((_, i) => i !== index).map((l, i) => ({ ...l, nome: `Lote ${i + 1}` })));
    setLoteAtivo((prev) => {
      if (prev === null) return null;
      if (prev === index) return null;
      return prev > index ? prev - 1 : prev;
    });
  };

  const removerArquivoDeLote = (loteIndex, url) => {
    setLotes((prev) => prev.map((l, i) => i === loteIndex ? { ...l, arquivos: l.arquivos.filter((u) => u !== url) } : l));
  };

  const handleIndividualFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingIndividual(true);
    try {
      const allFiles = [];
      const origHashes = [];
      for (const file of files) {
        const origHash = await hashFile(file);
        const split = await splitPdfIfNeeded(file);
        split.forEach((s) => { allFiles.push(s); origHashes.push(origHash); });
      }
      const { urls, falhas } = await subirArquivos(allFiles, origHashes);
      if (urls.length) setArquivosIndividuais((prev) => [...prev, ...urls]);
      toast({
        title: `${urls.length} arquivo(s) enviado(s)`,
        description: falhas.length ? `Não foi possível enviar: ${falhas.join(", ")}` : undefined,
        variant: falhas.length ? "destructive" : undefined,
      });
    } catch (error) {
      toast({ title: "Falha no envio", description: error?.message, variant: "destructive" });
    } finally {
      setUploadingIndividual(false);
      e.target.value = "";
    }
  };

  const removerArquivoIndividual = (url) => {
    setArquivosIndividuais((prev) => prev.filter((u) => u !== url));
  };

  const fileName = (url) => (url ? decodeURIComponent(url.split("/").pop() || "arquivo").slice(0, 40) : "arquivo");

  const hashFile = async (file) => {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  const criarDocumento = async (allArquivos, arquivosNf) => {
    // Renomeia os arquivos com IA: nº da NF/NFS-e (boleto: nº do documento) + unidade de negócio.
    let mapa = {};
    if (form.unidade_negocio && (arquivosNf || []).some((r) => r.numero_documento)) {
      setRenomeando(true);
      try {
        const { data } = await base44.functions.invoke("renomearArquivosIA", {
          arquivos: (arquivosNf || []).map((r) => ({ url: r.arquivo, numero_documento: r.numero_documento || "" })),
          unidade: form.unidade_negocio,
        });
        if (data?.ok) mapa = data.mapa || {};
      } catch { /* renomeação é melhor esforço; o envelope é criado mesmo assim */ }
      finally { setRenomeando(false); }
    }
    const troca = (u) => mapa[u] || u;
    const novosArquivos = allArquivos.map(troca);
    const novosLotes = lotes.map((l) => ({ ...l, arquivos: (l.arquivos || []).map(troca) }));
    const novosNf = (arquivosNf || []).map((r) => ({ ...r, arquivo: troca(r.arquivo) }));
    const all = await base44.entities.Documento.list("-created_date", 1000);
    // Número do envelope: maior número existente + 1, garantindo unicidade (não depende da contagem).
    const usados = new Set(all.map((d) => d.numero).filter(Boolean));
    const maxNum = all.reduce((m, d) => {
      const mt = (d.numero || "").match(/ENV-(\d+)/);
      return Math.max(m, mt ? parseInt(mt[1], 10) : 0);
    }, 0);
    let seq = maxNum + 1;
    let numero = `ENV-${String(seq).padStart(4, "0")}`;
    while (usados.has(numero)) { seq += 1; numero = `ENV-${String(seq).padStart(4, "0")}`; }
    const numerosNf = (arquivosNf || []).map((a) => a.numero_nf).filter(Boolean);
    const arquivosHash = (arquivosNf || []).map((a) => a.hash).filter(Boolean);
    const dados = dadosSignatario(form);
    const created = await base44.entities.Documento.create({
      ...dados,
      numero,
      arquivos: novosArquivos,
      arquivos_nf: novosNf.length ? novosNf : undefined,
      numeros_nf: numerosNf.length ? numerosNf : undefined,
      arquivos_hash: arquivosHash.length ? arquivosHash : undefined,
      lotes: novosLotes.length > 0 ? novosLotes : undefined,
      status: "pendente_gestao",
      pasta: "pendente",
      fluxo_hierarquico: !!signatarioRedirecionado(dados.signatario_nome),
      categoria: form.categoria,
    });

    const renomeados = Object.keys(mapa).length;
    toast({ title: "Envelope criado", description: (renomeados ? `${renomeados} arquivo(s) renomeado(s) com nº + unidade. ` : "") + (ehLaryssa ? `Envelope enviado para ${dados.destinatario_nome} assinar.` : signatarioRedirecionado(dados.signatario_nome) ? "Assine e coloque observação nas páginas antes de enviar a Joselio Serur." : numero) });

    navigate("/");
  };

  const confirmarDuplicidade = async () => {
    if (!pendDuplicidade || submitEmAndamento.current) return;
    submitEmAndamento.current = true;
    setCriandoDocumento(true);
    try {
      await criarDocumento(pendDuplicidade.allArquivos, pendDuplicidade.resultados);
      setShowDuplicidade(false);
      setPendDuplicidade(null);
    } catch {
      toast({ title: "Erro ao criar envelope", variant: "destructive" });
    } finally {
      submitEmAndamento.current = false;
      setCriandoDocumento(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.titulo.trim() || submitEmAndamento.current || showDuplicidade || uploading || uploadingIndividual) return;
    submitEmAndamento.current = true;
    setSaving(true);
    setVerificando(true);
    try {
      if (ehLaryssa && !form.destinatario_nome.trim()) {
        toast({ title: "Selecione o destinatário", description: "O envelope é enviado para a gestão escolhida assinar.", variant: "destructive" });
        return;
      }
      if (ehLaryssa && form.destinatario_nome.trim().toUpperCase() === "LARYSSA MATTOS") {
        toast({ title: "Destinatário inválido", description: "Você não assina como gestão: escolha o gestor que vai assinar.", variant: "destructive" });
        return;
      }
      // Rayane e Tamires assinam, mas não podem ser destinatárias.
      if (naoPodeSerDestinatario({ nome: form.destinatario_nome, email: form.destinatario_email })) {
        toast({ title: "Destinatário inválido", description: "Rayane e Tamires não recebem envelopes como destinatárias. Escolha outro destinatário.", variant: "destructive" });
        return;
      }

      const allArquivos = [...arquivosIndividuais, ...lotes.flatMap((l) => l.arquivos)];
      if (allArquivos.length === 0) {
        toast({ title: "Anexe ao menos um arquivo", variant: "destructive" });
        return;
      }

      // A verificação deve concluir antes de qualquer criação.
      // O conteúdo da resposta do serviço está em response.data, não na resposta externa.
      const { resultados, duplicidades } = await verificarArquivosEnvelope(allArquivos, hashMap);

      if (duplicidades.length > 0) {
        setPendDuplicidade({ resultados, duplicidades, allArquivos });
        setShowDuplicidade(true);
        return;
      }

      setVerificando(false);
      await criarDocumento(allArquivos, resultados);
    } catch (error) {
      toast({ title: "Envelope não criado", description: error?.response?.data?.error || error.message || "Não foi possível verificar os arquivos. Tente novamente.", variant: "destructive" });
    } finally {
      submitEmAndamento.current = false;
      setSaving(false);
      setVerificando(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Link>
        <h1 className="text-3xl font-heading tracking-tight mb-1">Novo envelope</h1>
        <p className="text-muted-foreground mb-8">Crie um envelope de assinatura, aponte o signatário e anexe quantos arquivos precisar.</p>

        <Card className="rounded-2xl border-border/60">
          <CardContent className="p-6">
            <form onSubmit={submit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="titulo">Título *</Label>
                <Input id="titulo" value={form.titulo} onChange={update("titulo")} placeholder="Contrato de prestação de serviços" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="descricao">Descrição</Label>
                <Textarea id="descricao" value={form.descricao} onChange={update("descricao")} rows={3} placeholder="Resumo do envelope a ser assinado" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="categoria">Categoria / Direcionamento *</Label>
                <select id="categoria" value={form.categoria} onChange={update("categoria")} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="notas_boletos">Notas e Boletos</option>
                  <option value="abastecimento">Abastecimento</option>
                </select>
                <p className="text-xs text-muted-foreground">Define para qual fluxo o envelope será direcionado.</p>
              </div>

              {ehLaryssa && (
                <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                  Você cria e envia o envelope; a assinatura da gestão é sempre do <strong>destinatário</strong> escolhido. Selecione o destinatário abaixo.
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="signatario">Signatário (pasta pendente será gerada para ele)</Label>
                <select id="signatario" value={form.signatario_cadastro_id} onChange={onSignatarioChange} disabled={signatarioFixo} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">— Selecionar do cadastro —</option>
                  {pessoas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
                <Input value={form.signatario_nome} readOnly={signatarioFixo} onChange={update("signatario_nome")} placeholder="Ou digite o nome do signatário" className="mt-2" />
                <Input type="email" value={form.signatario_email} readOnly={signatarioFixo} onChange={update("signatario_email")} placeholder="E-mail do signatário" className="mt-2" />
                {signatarioFixo && (
                  <p className="text-xs text-muted-foreground">
                    {ehLaryssa
                      ? "O signatário é o destinatário escolhido: você cria e envia, sem assinar."
                      : "Signatário fixo no seu usuário: este campo não pode ser alterado."}
                  </p>
                )}
                {signatarioRedirecionado(form.signatario_nome) && (
                  <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <strong>{form.signatario_nome}</strong> deverá assinar e informar observação em todas as páginas. Depois, envie a <strong>Joselio Serur</strong>, que assinará e marcará <strong>Autorizado</strong> antes do envio à diretoria.
                  </div>
                )}
                </div>

              <div className="space-y-2">
                <Label htmlFor="diretoria">Diretoria de destino (após assinatura do gestor)</Label>
                <select id="diretoria" value={form.diretoria} onChange={update("diretoria")} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">— Selecionar —</option>
                  {diretorias.map((c) => (<option key={c.id} value={c.diretoria || c.nome}>{c.diretoria || c.nome}</option>))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="unidade_negocio">Unidade de negócio</Label>
                <select id="unidade_negocio" value={form.unidade_negocio} onChange={update("unidade_negocio")} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">— Selecionar —</option>
                  {unidades.map((c) => (<option key={c.id} value={c.nome}>{c.nome}</option>))}
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="destinatario_sel">Destinatário</Label>
                  <select id="destinatario_sel" onChange={onDestinatarioChange} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                    <option value="">— Selecionar do cadastro —</option>
                    {destinatarios.map((c) => (<option key={c.id} value={c.id}>{c.nome}</option>))}
                  </select>
                  <Input value={form.destinatario_nome} onChange={update("destinatario_nome")} placeholder="Ou digite o nome do destinatário" className="mt-2" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="destinatario_email">E-mail do destinatário</Label>
                  <Input id="destinatario_email" type="email" value={form.destinatario_email} onChange={update("destinatario_email")} placeholder="email@exemplo.com" />
                  <p className="text-xs text-muted-foreground">O destinatário escolhido é quem assina e vê o envelope no painel.</p>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="data_limite">Data limite</Label>
                <Input id="data_limite" type="date" value={form.data_limite} onChange={update("data_limite")} />
              </div>
              <div className="space-y-3">
                <Label>Anexos</Label>
                <div className="grid sm:grid-cols-3 gap-3">
                  <button type="button" onClick={criarLote} className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 p-4 text-center hover:bg-brand/10 transition-colors">
                    <Layers className="w-5 h-5 text-brand" />
                    <span className="text-sm font-semibold text-brand">Criar lote</span>
                    <span className="text-xs text-muted-foreground">Agrupe arquivos em um lote</span>
                  </button>
                  <button type="button" onClick={() => setCapturaMobileOpen(true)} className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 p-4 text-center hover:bg-brand/10 transition-colors">
                    <Smartphone className="w-5 h-5 text-brand" />
                    <span className="text-sm font-semibold text-brand">Captura via celular</span>
                    <span className="text-xs text-muted-foreground">Use a câmera do celular</span>
                  </button>
                  <button type="button" onClick={() => individualInputRef.current?.click()} className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 p-4 text-center hover:bg-brand/10 transition-colors">
                    <Upload className="w-5 h-5 text-brand" />
                    <span className="text-sm font-semibold text-brand">Upload individual</span>
                    <span className="text-xs text-muted-foreground">Anexe arquivos avulsos</span>
                  </button>
                </div>
                <input ref={individualInputRef} type="file" className="hidden" multiple onChange={handleIndividualFiles} />

                {uploadingIndividual && (
                  <div className="flex items-center justify-center gap-2 rounded-lg bg-muted/30 py-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin" /> Enviando arquivos…
                  </div>
                )}

                {arquivosIndividuais.length > 0 && (
                  <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                        <Upload className="w-4 h-4 text-muted-foreground" /> Arquivos individuais · {arquivosIndividuais.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {arquivosIndividuais.map((url) => (
                        <div key={url} className="flex items-center gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-sm">
                          <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate flex-1">{fileName(url)}</span>
                          <button type="button" onClick={() => removerArquivoIndividual(url)} className="text-muted-foreground hover:text-destructive">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {loteAtivo !== null && lotes[loteAtivo] && (
                  <div className="rounded-xl border-2 border-brand/40 bg-brand/5 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
                        <FolderOpen className="w-4 h-4" /> {lotes[loteAtivo].nome} · {lotes[loteAtivo].arquivos.length} arquivo(s)
                      </span>
                      <button type="button" onClick={() => setLoteAtivo(null)} className="text-xs text-muted-foreground hover:text-foreground">
                        Fechar lote
                      </button>
                    </div>
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="flex items-center justify-center gap-2 cursor-pointer rounded-xl border-2 border-dashed border-brand/50 py-5 text-sm text-brand hover:bg-brand/10 transition-colors w-full">
                      {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      {uploading ? "Enviando…" : "Enviar arquivos para este lote"}
                    </button>
                    <input ref={fileInputRef} type="file" className="hidden" multiple onChange={handleFiles} />
                    {lotes[loteAtivo].arquivos.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {lotes[loteAtivo].arquivos.map((url) => (
                          <div key={url} className="flex items-center gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-sm">
                            <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span className="truncate flex-1">{fileName(url)}</span>
                            <button type="button" onClick={() => removerArquivoDeLote(loteAtivo, url)} className="text-muted-foreground hover:text-destructive">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {lotes.length > 0 && (
                  <div className="rounded-xl border border-dashed border-border bg-muted/20 p-3 text-center">
                    <p className="text-xs text-muted-foreground">Deseja criar mais um lote ou finalizar? Envie novos arquivos acima para o próximo lote, ou clique em <span className="font-medium text-foreground">Criar envelope</span> para finalizar.</p>
                  </div>
                )}

                {lotes.length > 0 && (
                  <div className="space-y-3">
                    {lotes.map((lote, li) => (
                      loteAtivo === li ? null : (
                        <div key={li} className="rounded-xl border border-border/60 bg-muted/20 p-3">
                          <div className="flex items-center justify-between mb-2">
                            <button type="button" onClick={() => setLoteAtivo(li)} className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-brand">
                              <FolderOpen className="w-4 h-4 text-muted-foreground" /> {lote.nome} · {lote.arquivos.length} arquivo(s)
                            </button>
                            <button type="button" onClick={() => removerLote(li)} className="text-muted-foreground hover:text-destructive text-xs">
                              Remover lote
                            </button>
                          </div>
                          {lote.arquivos.length > 0 ? (
                            <div className="space-y-1.5">
                              {lote.arquivos.map((url) => (
                                <div key={url} className="flex items-center gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-sm">
                                  <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                  <span className="truncate flex-1">{fileName(url)}</span>
                                  <button type="button" onClick={() => removerArquivoDeLote(li, url)} className="text-muted-foreground hover:text-destructive">
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground italic">Lote vazio — clique para abrir e enviar arquivos</p>
                          )}
                        </div>
                      )
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
                <Button type="submit" disabled={saving || uploading || uploadingIndividual || showDuplicidade || criandoDocumento || (arquivosIndividuais.length === 0 && lotes.flatMap((l) => l.arquivos).length === 0)} className="gap-2">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {renomeando ? "Renomeando arquivos…" : verificando ? "Verificando duplicidade…" : "Criar envelope"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
      <CapturaMobileDialog
        open={capturaMobileOpen}
        onClose={() => setCapturaMobileOpen(false)}
        formData={form}
        arquivosIniciais={arquivosIndividuais}
        onConcluido={() => navigate("/")}
      />
      <DuplicidadeDialog
        open={showDuplicidade}
        duplicidades={pendDuplicidade?.duplicidades || []}
        criando={criandoDocumento}
        onCancel={() => { if (!criandoDocumento) { setShowDuplicidade(false); setPendDuplicidade(null); } }}
        onConfirm={confirmarDuplicidade}
      />
    </div>
  );
}