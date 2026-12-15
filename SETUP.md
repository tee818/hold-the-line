# Turning on the mentor and callers

Hold the Line talks to AI the same way Bloodink does: with your own provider keys, typed into the app and kept on your phone only. Nothing to deploy and no server.

## Steps

1. Open Hold the Line and go to **Personas & settings → AI connection**.
2. Paste your **OpenRouter key** (the same kind of key Bloodink uses; you can make a new one at openrouter.ai under Keys, or reuse the one you have).
3. Pick a **Model**. The list is Bloodink's: GPT-4o, DeepSeek, Kimi, Qwen, GLM, Gemini, Grok and the rest, all through OpenRouter.
4. Optional, open any of these if you want them in the list too:
   - **Azure:** your endpoint, KEY 1 and the deployment name (gpt-4o).
   - **Featherless:** your key and the model names, one per line, copied from each model's Featherless page.
   - **Tinker:** your key and models (blank means Inkling 2 Mini Base).
5. Press **Save and test**. It sends one tiny message to the model you picked. When it says connected, callers and the mentor are live.

## Good to know

- **Keys stay on this phone.** They aren't in the code on GitHub and they aren't in backup files. On a new phone, type them in again.
- **Cost:** each reply is paid from your balance at the provider you picked, at that model's price. Prices differ a lot from model to model, and openrouter.ai/models shows each one. Featherless pay-as-you-go draws on your Featherless balance the same way.
- **Pictures** need a model marked "sees pictures" in the model list, like GPT-4o (your Azure gpt-4o counts). A picture costs more than the same message in words. If your model can't see pictures, the app says so before anything is sent.
- **Creativity** is the temperature, the same slider idea as Bloodink.
- **Base models** (Tinker) continue a script instead of following instructions, so they can play a caller but they're weak at the mentor's scoring, hints and post ideas. A chat model is the better pick for those.

## If the test fails

- **"The provider turned the key down":** the key was cut off when pasted, or was deleted. Paste it again.
- **"Out of credit":** top up at that provider.
- **"Couldn't reach Azure":** check the endpoint address.
- **Tinker can't be reached:** Tinker may not take calls straight from a web page. Bloodink shows the same message when that happens.
