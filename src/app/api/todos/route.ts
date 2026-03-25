import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { jsonError, withSharedAuth } from "@/lib/auth-verify";
import { getAmplifyDataClient, stripAmplifyModel, throwOnClientErrors } from "@/lib/server-data";

type Todo = {
  id: string;
  userId: string;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

function parseTitle(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(req: NextRequest) {
  try {
    return await withSharedAuth(req, async (auth) => {
      const client = getAmplifyDataClient();
      const { data, errors } = await client.models.Todo.listTodoByUserId({ userId: auth.userId }, { limit: 200 });
      throwOnClientErrors(errors, "listTodoByUserId");

      const todos = (data ?? [])
        .filter((item): item is NonNullable<typeof item> => item != null)
        .map((item) => stripAmplifyModel(item as Todo));

      return NextResponse.json({ todos }, { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function POST(req: NextRequest) {
  try {
    return await withSharedAuth(req, async (auth) => {
      console.log("Auth,",auth)
      const body = await req.json();
      const title = parseTitle(body?.title);
      if (!title) {
        return NextResponse.json({ error: "title is required" }, { status: 400 });
      }

      const now = new Date().toISOString();
      const payload: Todo = {
        id: uuidv4(),
        userId: auth.userId,
        title,
        completed: false,
        createdAt: now,
        updatedAt: now,
      };

      const client = getAmplifyDataClient();
      const { data, errors } = await client.models.Todo.create(payload);
      throwOnClientErrors(errors, "createTodo");

      return NextResponse.json(stripAmplifyModel(data as Todo), { status: 201 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}

export async function PUT(req: NextRequest) {
  try {
    return await withSharedAuth(req, async (auth) => {
      const body = await req.json();
      const id = typeof body?.id === "string" ? body.id.trim() : "";
      const title = body?.title === undefined ? undefined : parseTitle(body.title);
      const completed = typeof body?.completed === "boolean" ? body.completed : undefined;

      if (!id) {
        return NextResponse.json({ error: "id is required" }, { status: 400 });
      }

      const client = getAmplifyDataClient();
      const { data: existing, errors: listErrors } = await client.models.Todo.listTodoByUserId(
        { userId: auth.userId },
        { limit: 500 }
      );
      throwOnClientErrors(listErrors, "listTodoByUserId");

      const current = (existing ?? []).find((item) => item?.id === id);
      if (!current) {
        return NextResponse.json({ error: "Todo not found" }, { status: 404 });
      }

      const { data, errors } = await client.models.Todo.update({
        id,
        title: title ?? current.title,
        completed: completed ?? Boolean(current.completed),
        updatedAt: new Date().toISOString(),
      });
      throwOnClientErrors(errors, "updateTodo");

      return NextResponse.json(stripAmplifyModel(data as Todo), { status: 200 });
    });
  } catch (error) {
    return jsonError(error, "Internal server error");
  }
}