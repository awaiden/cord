export interface SlashCommandOptionDefinition {
  name: string;
  description: string;
  required?: boolean;
}

export interface SlashCommandDefinition {
  name: string;
  description: string;
  options?: SlashCommandOptionDefinition[];
}

export function defineCommand(def: SlashCommandDefinition): SlashCommandDefinition {
  return {
    name: def.name.trim().toLowerCase(),
    description: def.description.trim(),
    options: (def.options ?? []).map((opt) => ({
      name: opt.name.trim(),
      description: opt.description.trim(),
      required: Boolean(opt.required),
    })),
  };
}

export class SlashCommandBuilder {
  private readonly def: Required<SlashCommandDefinition>;

  constructor(name: string, description: string) {
    this.def = {
      name: name.trim().toLowerCase(),
      description: description.trim(),
      options: [],
    };
  }

  addOption(name: string, description: string, required = false): this {
    this.def.options.push({
      name: name.trim(),
      description: description.trim(),
      required,
    });
    return this;
  }

  toJSON(): SlashCommandDefinition {
    return {
      name: this.def.name,
      description: this.def.description,
      options: [...this.def.options],
    };
  }
}

export const POLL_NUMBER_EMOJIS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"] as const;

export function buildPollPayload(rawQuestion?: string, rawOptionsCsv?: string) {
  const question = (rawQuestion ?? "Community Poll").trim() || "Community Poll";
  const parsed = (rawOptionsCsv ?? "Yes, No")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, POLL_NUMBER_EMOJIS.length);
  const options = parsed.length >= 2 ? parsed : ["Yes", "No"];
  const reactions = POLL_NUMBER_EMOJIS.slice(0, options.length);
  const lines = options.map((opt, idx) => `${reactions[idx]} ${opt}`);
  const content = `📊 **Poll: ${question}**\n${lines.join("\n")}`;

  return {
    question,
    options,
    content,
    reactions,
    metadata: {
      poll: {
        question,
        options,
      },
    } satisfies Record<string, unknown>,
  };
}
