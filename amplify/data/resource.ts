import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

const schema = a.schema({
  Todo: a
    .model({
      id: a.string().required(),
      userId: a.string().required(),
      title: a.string().required(),
      completed: a.boolean().required(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    })
    .identifier(["id"])
    .secondaryIndexes((index) => [index("userId").queryField("listTodoByUserId")])
    .authorization((allow) => [allow.authenticated(), allow.publicApiKey()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
    apiKeyAuthorizationMode: {
      expiresInDays: 365,
    },
  },
});
