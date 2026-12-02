/* ═══════════════════════════════════════════════════════════
   RESTRIÇÕES ALIMENTARES (página escondida restricoes.html)

   Este arquivo entra como um ARQUIVO NOVO no projeto do Apps Script
   (Arquivos → + → Script → "restricoes"). Ele usa as constantes e
   funções que já existem no Code.gs (SPREADSHEET_ID, EMAIL_NOIVOS,
   jsonResponse, escapeHtml).

   Além de colar este arquivo, adicione UMA linha em cada roteador
   do Code.gs:

     no doGet, junto dos outros "if (action === ...)":
       if (action === "restricoesBusca") return handleRestricoesBusca(e, callback);

     no doPost, junto dos outros "if (action === ...)":
       if (action === "restricao") return handleRestricao(dados);

   GET  ?action=restricoesBusca&rowIds=12,13   → restrições já informadas
   POST action="restricao", registros: [{ rowId, nome, grupo, restricoes, detalhes }]

   ABA "RESTRICOES" (criada sozinha no primeiro envio)
   Col A: Data/Hora  B: RowId  C: Nome  D: Grupo
   Col E: Restrições (opções marcadas, separadas por "; ")
   Col F: Detalhes (texto livre)
   -> Cada convidado tem no máximo uma linha; um novo envio atualiza a linha.
═══════════════════════════════════════════════════════════ */

const SHEET_RESTRICOES = "RESTRICOES";

function getOrCreateRestricoesSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_RESTRICOES);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_RESTRICOES);
    sheet.appendRow(["Data/Hora", "RowId", "Nome", "Grupo", "Restrições", "Detalhes"]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function handleRestricoesBusca(e, callback) {
  const rowIds = String((e && e.parameter && e.parameter.rowIds) || "")
    .split(",").map(s => s.trim()).filter(Boolean);
  if (!rowIds.length) return jsonResponse({ registros: [] }, callback);

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(SHEET_RESTRICOES);
  if (!sheet) return jsonResponse({ registros: [] }, callback);

  const dados = sheet.getDataRange().getValues();
  const registros = [];
  for (let i = 1; i < dados.length; i++) {
    const rowId = String(dados[i][1] || "").trim();
    if (rowId && rowIds.includes(rowId)) {
      registros.push({
        rowId:      rowId,
        nome:       String(dados[i][2] || ""),
        restricoes: String(dados[i][4] || ""),
        detalhes:   String(dados[i][5] || "")
      });
    }
  }
  return jsonResponse({ registros }, callback);
}

function handleRestricao(dados) {
  const lista = Array.isArray(dados.registros) ? dados.registros : [];
  const registros = lista
    .map(r => ({
      rowId:      String(r.rowId || "").trim(),
      nome:       String(r.nome || "").trim().slice(0, 200),
      grupo:      String(r.grupo || "").trim().slice(0, 200),
      restricoes: String(r.restricoes || "").trim().slice(0, 500),
      detalhes:   String(r.detalhes || "").trim().slice(0, 1000)
    }))
    .filter(r => (r.rowId || r.nome) && (r.restricoes || r.detalhes));

  if (!registros.length) return jsonResponse({ sucesso: false, erro: "dados_incompletos" });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getOrCreateRestricoesSheet_();
    const atuais = sheet.getDataRange().getValues();

    registros.forEach(r => {
      let idx = -1;
      for (let i = 1; i < atuais.length; i++) {
        const linhaRowId = String(atuais[i][1] || "").trim();
        const linhaNome  = String(atuais[i][2] || "").trim();
        if ((r.rowId && linhaRowId === r.rowId) ||
            (!r.rowId && normalizarTexto(linhaNome) === normalizarTexto(r.nome))) {
          idx = i; break;
        }
      }
      const linha = [new Date(), r.rowId, r.nome, r.grupo, r.restricoes, r.detalhes];
      if (idx !== -1) {
        sheet.getRange(idx + 1, 1, 1, linha.length).setValues([linha]);
        atuais[idx] = linha;
      } else {
        sheet.appendRow(linha);
        atuais.push(linha);
      }
    });
  } finally {
    lock.releaseLock();
  }

  // Aviso interno aos noivos
  try {
    const linhasEmail = registros.map(r =>
      `<p><strong>${escapeHtml(r.nome)}:</strong> ${escapeHtml(r.restricoes || "—")}` +
      (r.detalhes ? `<br><em>${escapeHtml(r.detalhes)}</em>` : "") + `</p>`
    ).join("");
    MailApp.sendEmail({
      to:      EMAIL_NOIVOS,
      subject: `🥗 Restrição alimentar — ${registros[0].nome}`,
      htmlBody: `<p>Nova informação de restrição alimentar:</p>${linhasEmail}
                 <p><strong>Data:</strong> ${new Date().toLocaleString("pt-BR")}</p>`
    });
  } catch (err) {
    // Se o e-mail falhar, o registro na planilha já foi salvo.
  }

  return jsonResponse({ sucesso: true, total: registros.length });
}
