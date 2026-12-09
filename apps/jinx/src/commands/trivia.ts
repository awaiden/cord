import { SlashCommandBuilder } from "@cord/bot-sdk";
import type { CommandModuleExport } from "../loader";

export interface TriviaQuestion {
  question: string;
  choices: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

const TRIVIA_BANK: TriviaQuestion[] = [
  {
    question: "Which HTTP status code indicates a resource was successfully created?",
    choices: ["200 OK", "201 Created", "204 No Content", "301 Moved Permanently"],
    correctIndex: 1,
  },
  {
    question: "What does WebSocket opcode 10 represent in Cord's Gateway protocol?",
    choices: ["IDENTIFY", "HEARTBEAT", "HELLO", "DISPATCH"],
    correctIndex: 2,
  },
  {
    question: "Which PostgreSQL ORM is used in Cord's backend?",
    choices: ["Prisma", "TypeORM", "Drizzle ORM", "Knex"],
    correctIndex: 2,
  },
  {
    question: "Which runtime powers Cord's API and WebSocket Gateway?",
    choices: ["Deno", "Bun", "Node 16", "Cloudflare Workers"],
    correctIndex: 1,
  },
];

const CHOICE_LETTERS = ["A", "B", "C", "D"] as const;
const CHOICE_EMOJIS = ["🇦", "🇧", "🇨", "🇩"] as const;

const createTriviaCommands: CommandModuleExport = () => {
  const activeByChannel = new Map<string, TriviaQuestion>();
  const scoresByGuild = new Map<string, Map<string, { label: string; score: number }>>();

  return [
    {
      command: new SlashCommandBuilder(
        "trivia",
        "Start a multiple-choice trivia question in this channel",
      ),
      async execute(ctx) {
        const q = TRIVIA_BANK[Math.floor(Math.random() * TRIVIA_BANK.length)] ?? TRIVIA_BANK[0]!;
        activeByChannel.set(ctx.channelId, q);

        const lines = q.choices.map((c, i) => `${CHOICE_EMOJIS[i]} **${CHOICE_LETTERS[i]}.** ${c}`);
        const msg = await ctx.reply(
          `🧠 **Trivia Time!**\n${q.question}\n\n${lines.join("\n")}\n\nReply with \`/answer choice:A\` (or B/C/D).`,
        );
        for (const emoji of CHOICE_EMOJIS) {
          await ctx.react(msg.id, emoji);
        }
      },
    },
    {
      command: new SlashCommandBuilder(
        "answer",
        "Answer the active trivia question in this channel",
      ).addOption("choice", "Your answer (A, B, C, or D)", true),
      async execute(ctx) {
        const active = activeByChannel.get(ctx.channelId);
        if (!active) {
          await ctx.reply("🧠 No active trivia question here. Start one with `/trivia`!");
          return;
        }

        const raw = (ctx.args.choice ?? "").trim().toUpperCase();
        const idx = CHOICE_LETTERS.indexOf(raw as (typeof CHOICE_LETTERS)[number]);
        if (idx === -1) {
          await ctx.reply("⚠️ Please answer with `A`, `B`, `C`, or `D`.");
          return;
        }

        if (idx !== active.correctIndex) {
          await ctx.reply(
            `❌ Not quite, **${ctx.user.username ?? ctx.user.name}**! Try another letter.`,
          );
          return;
        }

        activeByChannel.delete(ctx.channelId);
        let guildScores = scoresByGuild.get(ctx.guildId);
        if (!guildScores) {
          guildScores = new Map();
          scoresByGuild.set(ctx.guildId, guildScores);
        }
        const handle = ctx.user.username ? `@${ctx.user.username}` : ctx.user.name;
        const current = guildScores.get(ctx.user.id) ?? { label: handle, score: 0 };
        current.score += 1;
        current.label = handle;
        guildScores.set(ctx.user.id, current);

        await ctx.reply(
          `🎉 Correct, **${handle}**! The answer was **${CHOICE_LETTERS[active.correctIndex]}. ${active.choices[active.correctIndex]}**. You now have **${current.score}** point(s)!`,
        );
      },
    },
    {
      command: new SlashCommandBuilder(
        "leaderboard",
        "Show the trivia leaderboard for this server",
      ),
      async execute(ctx) {
        const guildScores = scoresByGuild.get(ctx.guildId);
        if (!guildScores || guildScores.size === 0) {
          await ctx.reply("🏆 No trivia scores yet! Run `/trivia` to play.");
          return;
        }

        const top = Array.from(guildScores.values())
          .sort((a, b) => b.score - a.score)
          .slice(0, 10)
          .map((entry, idx) => `${idx + 1}. **${entry.label}** — ${entry.score} pt(s)`);

        await ctx.reply(`🏆 **Trivia Leaderboard**\n${top.join("\n")}`);
      },
    },
  ];
};

export default createTriviaCommands;
