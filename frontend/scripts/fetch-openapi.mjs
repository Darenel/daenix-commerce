import { mkdir, writeFile } from 'node:fs/promises';
import openapiTS, { astToString } from 'openapi-typescript';

const services = {
  inventory: 'http://localhost:8082/v3/api-docs',
  orders: 'http://localhost:8083/v3/api-docs',
  notifications: 'http://localhost:8084/v3/api-docs',
};

const outDir = new URL('../src/api/generated/', import.meta.url);
await mkdir(outDir, { recursive: true });

let failed = false;
for (const [name, url] of Object.entries(services)) {
  try {
    const ast = await openapiTS(new URL(url));
    const header = `// Source: ${url} (openapi-typescript).\n`;
    await writeFile(new URL(`${name}.ts`, outDir), header + astToString(ast));
    console.log(`OK   ${name} <- ${url}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name} <- ${url}: ${error instanceof Error ? error.message : error}`);
  }
}
if (failed) process.exitCode = 1;
