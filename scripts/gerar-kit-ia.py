#!/usr/bin/env python3
"""
gerar-kit-ia.py

Une Graphify + Repomix: gera notas Markdown de RELAÇÕES entre os arquivos do
projeto, mapeadas para os blocos Repomix de `repomix-out/`. Assim um agente de IA
externo (sem acesso ao repositório) sabe em qual bloco está cada arquivo e com
quais arquivos ele se conecta.

Fontes:
  - graphify-out/graph.json   (relações: imports, calls, references...)
  - scripts/gerar-repomix.sh  (definição dos blocos; lida daqui, fonte única)

Saída (em repomix-out/):
  10-kit-leia-primeiro.md      como navegar: blocos, conteúdo, receitas
  11-relacoes-entre-blocos.md  dependências bloco -> bloco (tabela + Mermaid)
  12-mapa-de-arquivos.md       por arquivo: bloco, símbolos, depende de, usado por
  13-modulos-funcionais.md     comunidades do grafo (arquivos que trabalham juntos)
  14-grafo-resumo.md           cópia do GRAPH_REPORT.md

Uso:  python3 scripts/gerar-kit-ia.py      (somente biblioteca padrão)
Normalmente é chamado no fim de scripts/gerar-repomix.sh.

Genérico: serve para qualquer projeto que tenha scripts/gerar-repomix.sh no
padrão `gerar "NN-nome.md" "globs"` e um graphify-out/graph.json. Receitas de
carregamento são lidas das linhas `echo "  - Tarefa ....: 00 + 04"` do script.
Versão canônica: ~/.kiro/skills/repomix-contextual/scripts/gerar-kit-ia.py
"""

from __future__ import annotations

import json
import re
import shutil
import sys
from collections import Counter, defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
GRAFO = RAIZ / "graphify-out" / "graph.json"
RELATORIO = RAIZ / "graphify-out" / "GRAPH_REPORT.md"
SCRIPT_REPOMIX = RAIZ / "scripts" / "gerar-repomix.sh"
SAIDA = RAIZ / "repomix-out"

# Relações entre arquivos que interessam ao agente (as demais são internas ao arquivo).
REL_DEPENDENCIA = {"imports", "imports_from", "dynamic_import", "re_exports"}
REL_CHAMADA = {"calls", "indirect_call"}
REL_REFERENCIA = {"references"}
# Imports de pacotes npm são resolvidos pelo Graphify para o manifesto; tratá-los
# como pacote externo (e não como ligação com package.json).
MANIFESTOS = {
    "package.json", "pyproject.toml", "requirements.txt", "Cargo.toml", "go.mod",
    "composer.json", "Gemfile", "pom.xml", "build.gradle", "build.gradle.kts",
}
MAX_SIMBOLOS = 15
MAX_CHAMADAS_POR_ALVO = 6


# ---------------------------------------------------------------- blocos repomix
def ler_blocos() -> list[dict]:
    """Extrai (arquivo, globs, descrição) de cada `gerar "NN-x.md" "globs"`."""
    texto = SCRIPT_REPOMIX.read_text(encoding="utf-8")
    blocos = []
    padrao = re.compile(
        r'((?:^#[^\n]*\n)*)gerar\s+"([^"]+)"\s*\\?\s*\n?\s*"([^"]+)"', re.MULTILINE
    )
    for comentario, arquivo, globs in padrao.findall(texto):
        desc = " ".join(
            l.lstrip("#").strip() for l in comentario.strip().splitlines() if l.strip()
        )
        desc = re.sub(r"^\d+\s*[—-]\s*", "", desc)
        blocos.append(
            {
                "arquivo": arquivo,
                "globs": [g.strip() for g in globs.split(",") if g.strip()],
                "descricao": desc,
            }
        )
    if not blocos:
        sys.exit(f"Nenhum bloco encontrado em {SCRIPT_REPOMIX}")
    return blocos


def ler_receitas() -> list[str]:
    """Lê `echo "  - Tarefa ......: 00 + 04"` do script de regeneração."""
    texto = SCRIPT_REPOMIX.read_text(encoding="utf-8")
    receitas = []
    for tarefa, blocos in re.findall(r'echo\s+"\s*-\s*(.+?)\s*\.{2,}\s*:\s*([^"]+)"', texto):
        if "onboarding" in tarefa.lower():
            continue  # o kit já define o onboarding (começa pelo 10)
        receitas.append(f"- {tarefa}: `10`, `12` + {blocos.strip()}")
    return receitas


def nome_projeto() -> str:
    try:
        nome = json.loads((RAIZ / "package.json").read_text(encoding="utf-8")).get("name")
        if nome:
            return nome
    except (OSError, ValueError):
        pass
    return RAIZ.name


def glob_para_regex(glob: str) -> re.Pattern:
    """Converte glob estilo repomix (**, *, ?) em regex ancorada."""
    out, i = [], 0
    while i < len(glob):
        c = glob[i]
        if glob.startswith("**/", i):
            out.append("(?:.*/)?")
            i += 3
        elif glob.startswith("**", i):
            out.append(".*")
            i += 2
        elif c == "*":
            out.append("[^/]*")
            i += 1
        elif c == "?":
            out.append("[^/]")
            i += 1
        else:
            out.append(re.escape(c))
            i += 1
    return re.compile("^" + "".join(out) + "$")


def montar_localizador(blocos):
    regras = [(b["arquivo"], [glob_para_regex(g) for g in b["globs"]]) for b in blocos]

    def bloco_de(caminho: str) -> str | None:
        for arquivo, regexes in regras:
            if any(r.match(caminho) for r in regexes):
                return arquivo
        return None

    return bloco_de


# ---------------------------------------------------------------- grafo
def relativo(caminho: str | None) -> str | None:
    if not caminho:
        return None
    p = caminho.replace("\\", "/")
    raiz = str(RAIZ).replace("\\", "/") + "/"
    return p[len(raiz):] if p.startswith(raiz) else p


def carregar_grafo():
    if not GRAFO.exists():
        sys.exit("graphify-out/graph.json não existe. Rode: graphify update .")
    g = json.loads(GRAFO.read_text(encoding="utf-8"))
    nos = {n["id"]: n for n in g["nodes"]}
    for n in nos.values():
        arq = relativo(n.get("source_file"))
        # caminho que não existe no disco = módulo externo resolvido pelo nome
        n["_arq"] = arq if arq and (RAIZ / arq).is_file() else None
    return g, nos, g.get("links") or g.get("edges") or []


def nome_simbolo(n: dict) -> str:
    return n.get("label") or n["id"]


def nome_pacote(bruto: str) -> str:
    """`ref_node_test` -> `node:test`; `ref_eslint_js` -> `eslint_js`."""
    nome = bruto.removeprefix("ref_")
    if nome.startswith("node_"):
        return "node:" + nome[len("node_"):]
    return nome


def analisar(g, nos, arestas, bloco_de):
    arquivos = defaultdict(
        lambda: {
            "simbolos": [],
            "depende": set(),
            "usado_por": set(),
            "chama": defaultdict(set),
            "chamado_por": set(),
            "referencia": set(),
            "referenciado_por": set(),
            "externos": set(),
            "comunidades": Counter(),
            "tipo": None,
        }
    )

    for n in nos.values():
        arq = n["_arq"]
        if not arq:
            continue
        info = arquivos[arq]
        info["tipo"] = info["tipo"] or n.get("file_type")
        if n.get("community_name"):
            info["comunidades"][nome_pacote(n["community_name"])] += 1
        if n.get("_callable") and n.get("source_location") not in (None, "L1"):
            info["simbolos"].append((nome_simbolo(n), n.get("source_location", "")))

    for e in arestas:
        rel = e.get("relation")
        a, b = nos.get(e.get("source")), nos.get(e.get("target"))
        if not a or not b:
            continue
        fa, fb = a["_arq"], b["_arq"]
        eh_manifesto = lambda f: bool(f) and Path(f).name in MANIFESTOS  # noqa: E731
        if eh_manifesto(fb) and not eh_manifesto(fa) and rel in REL_DEPENDENCIA | REL_CHAMADA:
            fb = None  # pacote npm: vira "pacote externo"
        if rel in REL_DEPENDENCIA:
            if fa and not fb:
                nome = nome_simbolo(b)
                # ids internos do Graphify: "ref_x" = pacote; "src_..." = arquivo local
                # não resolvido (ex.: import de CSS), que não é pacote externo
                if nome.startswith("src_"):
                    continue
                arquivos[fa]["externos"].add(nome_pacote(nome))
            elif fa and fb and fa != fb:
                arquivos[fa]["depende"].add(fb)
                arquivos[fb]["usado_por"].add(fa)
        elif rel in REL_CHAMADA and fa and fb and fa != fb:
            arquivos[fa]["chama"][fb].add(nome_simbolo(b))
            arquivos[fb]["chamado_por"].add(fa)
            arquivos[fa]["depende"].add(fb)
            arquivos[fb]["usado_por"].add(fa)
        elif rel in REL_REFERENCIA and fa and fb and fa != fb:
            arquivos[fa]["referencia"].add(fb)
            arquivos[fb]["referenciado_por"].add(fa)

    for arq, info in arquivos.items():
        info["bloco"] = bloco_de(arq)
        info["comunidade"] = (
            info["comunidades"].most_common(1)[0][0] if info["comunidades"] else None
        )
    return arquivos


# ---------------------------------------------------------------- escrita
def link(arq: str, arquivos) -> str:
    bloco = arquivos[arq]["bloco"] if arq in arquivos else None
    return f"`{arq}` ({bloco or 'fora dos blocos'})"


def escrever_mapa(arquivos, blocos) -> str:
    linhas = [
        "# Mapa de arquivos e relações",
        "",
        "Para cada arquivo: o bloco Repomix onde está o conteúdo, os símbolos que ele",
        "define (com linha), de quem depende e quem depende dele. Use para navegar",
        "entre os blocos sem precisar do repositório.",
        "",
        "Legenda: **depende de** = importa ou chama; **usado por** = o inverso;",
        "**referências** = documentos que citam o arquivo (ou que ele cita).",
        "",
    ]
    ordem = [b["arquivo"] for b in blocos] + [None]
    por_bloco = defaultdict(list)
    for arq in arquivos:
        por_bloco[arquivos[arq]["bloco"]].append(arq)

    for bloco in ordem:
        lista = sorted(por_bloco.get(bloco, []))
        if not lista:
            continue
        linhas += [f"## {bloco or 'Fora dos blocos Repomix'}", ""]
        for arq in lista:
            i = arquivos[arq]
            tem_relacao = any(
                (i["depende"], i["usado_por"], i["referencia"], i["referenciado_por"], i["externos"])
            )
            # documentos sem nenhuma ligação com código só poluem o mapa
            if i["tipo"] == "document" and not (i["referencia"] or i["referenciado_por"]):
                continue
            linhas.append(f"### `{arq}`")
            if i["comunidade"]:
                linhas.append(f"- Módulo funcional: {i['comunidade']}")
            if i["simbolos"]:
                vistos, simb = set(), []
                for nome, loc in i["simbolos"]:
                    if nome not in vistos:
                        vistos.add(nome)
                        simb.append(f"`{nome}` {loc}".strip())
                extra = len(simb) - MAX_SIMBOLOS
                linhas.append(
                    "- Define: " + ", ".join(simb[:MAX_SIMBOLOS]) + (f" (+{extra})" if extra > 0 else "")
                )
            if i["depende"]:
                itens = []
                for alvo in sorted(i["depende"]):
                    chamadas = sorted(i["chama"].get(alvo, ()))
                    sufixo = ""
                    if chamadas:
                        mostra = ", ".join(f"`{c}`" for c in chamadas[:MAX_CHAMADAS_POR_ALVO])
                        resto = len(chamadas) - MAX_CHAMADAS_POR_ALVO
                        sufixo = f" → usa {mostra}" + (f" (+{resto})" if resto > 0 else "")
                    itens.append(f"  - {link(alvo, arquivos)}{sufixo}")
                linhas.append("- Depende de:")
                linhas += itens
            if i["usado_por"]:
                linhas.append("- Usado por: " + ", ".join(link(a, arquivos) for a in sorted(i["usado_por"])))
            if i["externos"]:
                linhas.append("- Pacotes externos: " + ", ".join(f"`{x}`" for x in sorted(i["externos"])))
            refs = i["referencia"] | i["referenciado_por"]
            if refs:
                linhas.append("- Referências cruzadas: " + ", ".join(link(a, arquivos) for a in sorted(refs)))
            if not tem_relacao and not i["simbolos"]:
                linhas.append("- Sem relações detectadas com outros arquivos.")
            linhas.append("")
    return "\n".join(linhas)


def escrever_blocos(arquivos, blocos) -> str:
    nomes = [b["arquivo"] for b in blocos]
    matriz = Counter()
    for arq, i in arquivos.items():
        for alvo in i["depende"] | i["referencia"]:
            ba, bb = i["bloco"], arquivos[alvo]["bloco"] if alvo in arquivos else None
            if ba and bb and ba != bb:
                matriz[(ba, bb)] += 1

    curto = {n: n.split("-", 1)[0] for n in nomes}
    linhas = [
        "# Relações entre blocos",
        "",
        "Quantas ligações (imports, chamadas, referências) saem de arquivos de um bloco",
        "(linha) para arquivos de outro bloco (coluna). Indica quais blocos carregar juntos.",
        "",
        "| de \\ para | " + " | ".join(curto[n] for n in nomes) + " |",
        "|---|" + "---|" * len(nomes),
    ]
    for a in nomes:
        celulas = [str(matriz[(a, b)]) if matriz[(a, b)] else "·" for b in nomes]
        linhas.append(f"| **{a}** | " + " | ".join(celulas) + " |")

    linhas += ["", "```mermaid", "flowchart LR"]
    for n in nomes:
        linhas.append(f'  B{curto[n]}["{n.removesuffix(".md")}"]')
    for (a, b), qtd in sorted(matriz.items(), key=lambda x: -x[1]):
        linhas.append(f"  B{curto[a]} -->|{qtd}| B{curto[b]}")
    linhas += ["```", ""]

    linhas += ["## Pares mais acoplados", ""]
    for (a, b), qtd in matriz.most_common(10):
        linhas.append(f"- `{a}` → `{b}`: {qtd} ligações")
    return "\n".join(linhas) + "\n"


def escrever_modulos(arquivos) -> str:
    grupos = defaultdict(list)
    for arq, i in arquivos.items():
        if i["comunidade"] and i["tipo"] == "code":
            grupos[i["comunidade"]].append(arq)
    linhas = [
        "# Módulos funcionais (comunidades do grafo)",
        "",
        "Arquivos de código que o Graphify agrupou por densidade de ligações. Um módulo",
        "pode atravessar vários blocos Repomix: é o conjunto a ler junto para entender",
        "uma funcionalidade de ponta a ponta.",
        "",
    ]
    for nome, lista in sorted(grupos.items(), key=lambda x: (-len(x[1]), x[0])):
        if len(lista) < 2:
            continue
        blocos = sorted({arquivos[a]["bloco"] or "fora dos blocos" for a in lista})
        linhas += [f"## {nome}", f"- Blocos: {', '.join(f'`{b}`' for b in blocos)}"]
        linhas += [f"- `{a}`" for a in sorted(lista)]
        linhas.append("")
    return "\n".join(linhas)


def escrever_indice(arquivos, blocos, g) -> str:
    contagem = Counter(i["bloco"] for i in arquivos.values())
    fora = sorted(a for a, i in arquivos.items() if not i["bloco"])
    commit = (g.get("built_at_commit") or "")[:8]
    linhas = [
        f"# Kit de contexto do projeto {nome_projeto()} — LEIA PRIMEIRO",
        "",
        "Este kit representa o repositório sem cloná-lo. Ele tem duas camadas:",
        "",
        "1. **Conteúdo** (`00`–`09`): arquivos do projeto empacotados pelo Repomix,",
        "   agrupados por contexto. Cada arquivo aparece com o caminho original.",
        "2. **Relações** (`10`–`14`): gerado a partir do grafo do Graphify. Diz em qual",
        "   bloco está cada arquivo e como os arquivos se ligam.",
        "",
        f"Grafo construído no commit `{commit}`.",
        "",
        "## Como navegar",
        "",
        "1. Para saber onde algo está: procure o arquivo ou símbolo em `12-mapa-de-arquivos.md`.",
        "   Ele indica o bloco e a linha (`L38`) da definição.",
        "2. Para seguir uma ligação: cada dependência mostra entre parênteses o bloco onde o",
        "   arquivo de destino está. Abra esse bloco e procure o caminho.",
        "3. Para entender uma funcionalidade inteira: use `13-modulos-funcionais.md`.",
        "4. Para decidir quais blocos ler juntos: use `11-relacoes-entre-blocos.md`.",
        "5. Para a visão geral da arquitetura: `14-grafo-resumo.md`.",
        "",
        "O grafo serve para navegar, não substitui o conteúdo. Se o projeto define uma",
        "ordem de precedência entre documentos, ela está nos blocos de documentação e vale",
        "acima deste mapa.",
        "",
        "## Blocos de conteúdo",
        "",
        "| Bloco | Conteúdo | Arquivos no grafo |",
        "|---|---|---|",
        "| `00-estrutura.md` | Árvore completa do projeto (sem conteúdo) | — |",
    ]
    for b in blocos:
        linhas.append(f"| `{b['arquivo']}` | {b['descricao']} | {contagem.get(b['arquivo'], 0)} |")
    linhas += [
        "",
        "## Receitas por tarefa",
        "",
        "- Onboarding: `10` → `14` → `00` → demais blocos em ordem",
        *ler_receitas(),
        "- Para outras tarefas: veja os pares mais acoplados em `11-relacoes-entre-blocos.md`.",
        "",
    ]
    if fora:
        linhas += [
            "## Arquivos no grafo que não estão em nenhum bloco",
            "",
            "Estes arquivos aparecem nas relações, mas o conteúdo não foi empacotado:",
            "",
        ] + [f"- `{a}`" for a in fora] + [""]
    return "\n".join(linhas)


def main():
    blocos = ler_blocos()
    g, nos, arestas = carregar_grafo()
    arquivos = analisar(g, nos, arestas, montar_localizador(blocos))
    SAIDA.mkdir(exist_ok=True)

    saidas = {
        "10-kit-leia-primeiro.md": escrever_indice(arquivos, blocos, g),
        "11-relacoes-entre-blocos.md": escrever_blocos(arquivos, blocos),
        "12-mapa-de-arquivos.md": escrever_mapa(arquivos, blocos),
        "13-modulos-funcionais.md": escrever_modulos(arquivos),
    }
    for nome, conteudo in saidas.items():
        (SAIDA / nome).write_text(conteudo, encoding="utf-8")
    if RELATORIO.exists():
        shutil.copyfile(RELATORIO, SAIDA / "14-grafo-resumo.md")

    for nome in [*saidas, "14-grafo-resumo.md"]:
        p = SAIDA / nome
        if p.exists():
            print(f"  {nome:34s} {p.stat().st_size:8d} bytes  (~{p.stat().st_size // 4} tokens)")


if __name__ == "__main__":
    main()
