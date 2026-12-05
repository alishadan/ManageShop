import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

const TITLES = {
    '01-context-dfd': 'DFD Level 0 - Context Diagram',
    '02-level1-dfd': 'DFD Level 1 - Main Processes',
    '03-use-case': 'Use Case Diagram',
    '04-class-diagram': 'Class Diagram',
    '05-sequence-add-customer': 'Sequence - Add Customer',
    '06-navigation-map': 'Screen Navigation Map',
    '07-erd': 'Entity Relationship Diagram',
    '08-module-dependencies': 'Module Dependencies',
    '09-backend-request-flow': 'Backend Request Flow',
    '10-api-contract': 'API Contract - JS Functions to Endpoints',
    '11-database-functions': 'Storage Layer - Function Map',
    '12-sequence-save': 'Sequence - Save Records',
    '13-sequence-search': 'Sequence - Search Records',
    '14-schema-mapping': 'Database Schema and JSON Mapping',
    '15-invoice-save': 'Sequence - Save Invoice',
};

const escapeHtml = (text) =>
    text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

const files = (await readdir(root)).filter((file) => file.endsWith('.mmd')).sort();

const sections = [];

for (const file of files) {
    const name = file.replace(/\.mmd$/, '');
    const source = await readFile(path.join(root, file), 'utf8');
    const title = TITLES[name] ?? name;

    sections.push(`
        <figure class="diagram" data-name="${name}">
            <figcaption>
                <span>${title}</span>
                <button type="button" class="download">Download SVG</button>
            </figcaption>
            <pre class="mermaid">${escapeHtml(source)}</pre>
        </figure>`);
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>EditManageShop - Diagrams</title>
    <style>
        :root {
            --ink: #111;
            --line: #d5d7d5;
            --muted: #63676a;
            --accent: #2e7d32;
            --surface: #f4f5f4;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            padding: 24px;
            background: #e9eae9;
            color: var(--ink);
            font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
            font-size: 15px;
            line-height: 1.45;
        }
        header { max-width: 1400px; margin: 0 auto 18px; }
        h1 { margin: 0 0 4px; font-size: 22px; }
        header p { margin: 0; color: var(--muted); }
        main { max-width: 1400px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
        figure.diagram {
            margin: 0;
            padding: 14px 16px 18px;
            background: #fff;
            border: 1px solid var(--line);
            border-radius: 8px;
            overflow: auto;
        }
        figcaption {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 12px;
            padding-bottom: 10px;
            border-bottom: 1px solid var(--line);
            font-weight: 700;
        }
        button.download {
            padding: 6px 12px;
            border: 1px solid var(--ink);
            border-radius: 6px;
            background: var(--surface);
            color: var(--ink);
            font: inherit;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
        }
        button.download:hover { background: var(--accent); border-color: var(--accent); color: #fff; }
        figure.diagram svg { max-width: 100%; height: auto; }
        .error { color: #b00020; font-weight: 700; }
    </style>
</head>
<body>
    <header>
        <h1>EditManageShop - Diagrams</h1>
        <p>Mermaid sources live next to this file as .mmd. Edit a source, run "node build.mjs", then reload.</p>
    </header>
    <main>${sections.join('')}
    </main>

    <script src="vendor/mermaid.min.js"></script>
    <script>
        const params = new URLSearchParams(location.search);

        function serialize(svg) {
            const clone = svg.cloneNode(true);
            clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
            clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
            return '<?xml version="1.0" encoding="UTF-8"?>\\n' + new XMLSerializer().serializeToString(clone);
        }

        function download(figure) {
            const svg = figure.querySelector('svg');
            if (!svg) return;

            const blob = new Blob([serialize(svg)], { type: 'image/svg+xml' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = figure.dataset.name + '.svg';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }

        (async () => {
            const errors = [];

            try {
                mermaid.initialize({
                    startOnLoad: false,
                    theme: 'default',
                    htmlLabels: false,
                    flowchart: { htmlLabels: false },
                    class: { htmlLabels: false },
                    sequence: { useMaxWidth: true },
                    er: { useMaxWidth: true }
                });

                for (const node of document.querySelectorAll('pre.mermaid')) {
                    try {
                        await mermaid.run({ nodes: [node] });
                    } catch (error) {
                        errors.push(node.textContent.trim().split('\\n')[0] + ': ' + error.message);
                        node.classList.add('error');
                        node.textContent = 'ERROR: ' + error.message;
                    }
                }

                for (const figure of document.querySelectorAll('figure.diagram')) {
                    const svg = figure.querySelector('svg');
                    if (!svg) continue;

                    const box = svg.viewBox.baseVal;
                    if (box && box.width) {
                        svg.setAttribute('width', box.width);
                        svg.setAttribute('height', box.height);
                    }
                    svg.removeAttribute('style');

                    figure.querySelector('.download').addEventListener('click', () => download(figure));
                }

                window.__errors = errors;
                window.__rendered = true;

                if (params.has('save')) {
                    const results = [];
                    for (const figure of document.querySelectorAll('figure.diagram')) {
                        const svg = figure.querySelector('svg');
                        if (!svg) {
                            results.push(figure.dataset.name + ':missing');
                            continue;
                        }

                        const response = await fetch('/save?name=' + encodeURIComponent(figure.dataset.name), {
                            method: 'POST',
                            body: serialize(svg)
                        });
                        results.push(figure.dataset.name + ':' + response.status);
                    }
                    window.__saved = results.join(' ');
                }
            } catch (error) {
                window.__errors = [String(error)];
                window.__rendered = true;
                console.error(error);
            }
        })();
    </script>
</body>
</html>
`;

await writeFile(path.join(root, 'diagrams.html'), html, 'utf8');
console.log(`Built diagrams.html with ${files.length} diagrams.`);
