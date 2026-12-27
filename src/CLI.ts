#!/usr/bin/env node

import { Command, Option } from "commander";
import { generatePlateauGSITileTexture } from "./PlateauGSITileTextureGenerator.js";

const program = new Command();
program
  .command("generateTexture")
  .argument("<meshCode>", "Japan Standard Regional Mesh Code")
  .option("--zoomLevel <number>")
  .option("--style <string>")
  .addOption(
    new Option(
      "--ext <string>",
      "file extension of the tiles that the style provides",
    )
      .choices(["jpg", "png"])
      .default("jpg"),
  )
  .action((meshCode, options) => {
    generatePlateauGSITileTexture(meshCode, {
      zoomLevel: options.zoomLevel,
      style: options.style,
      ext: options.ext,
    });
  });

program.parse(process.argv);
