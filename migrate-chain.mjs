import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(`${process.cwd()}/packages/entities-uniqueness/package.json`);
const { Project } = require("ts-morph");

const project = new Project({ skipAddingFilesFromTsConfig: true });
for (const file of ["packages/utils/node/worker.ts", "packages/utils/tests/worker.test.ts"]) {
	const source = project.addSourceFileAtPath(file);
	project.removeSourceFile(source, { removeFromDisk: true });
	console.log("removed", file, "exists:", fs.existsSync(file));
}
