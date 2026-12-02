// A leitura por IA (número da NF/boleto) só faz sentido para documentos fiscais.
// Vídeos, áudios e outros anexos não têm número de documento: enviá-los ao modelo
// gera erro ou número inventado (falso positivo de duplicidade e renomeação errada).
const EXTENSOES_DOCUMENTO = ["pdf", "jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff", "heic"];

export const extensaoDoArquivo = (url) => {
  const nome = decodeURIComponent(String(url || "").split("?")[0].split("/").pop() || "");
  const partes = nome.split(".");
  return partes.length > 1 ? partes[partes.length - 1].toLowerCase() : "";
};

export const ehDocumentoFiscal = (url) => EXTENSOES_DOCUMENTO.includes(extensaoDoArquivo(url));