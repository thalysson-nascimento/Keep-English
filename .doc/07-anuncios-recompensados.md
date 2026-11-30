# Vídeo premiado para antecipar testes

O botão aparece quando o bloqueio é apenas o intervalo de 30 minutos. O modal oferece Assistir e Cancelar e informa a recompensa: um teste. Falha, cancelamento ou anúncio sem recompensa não liberam testes.

## Integração Android

O app Android usa a ponte `KeepEnglishAds`, evento `keepEnglishRewardedInterstitial` e Google AdMob. A versão 2 da ponte inclui o identificador opaco da solicitação em `ServerSideVerificationOptions.customData`. O evento do aparelho não autoriza sozinho a recompensa no servidor.

O bloco `keep-english-video-reward` (`ca-app-pub-8691674404508428/3623110189`) é do formato **Premiado**. O Android deve carregá-lo com `RewardedAd` e `RewardedAdLoadCallback`. Usar `RewardedInterstitialAd` com esse bloco causa incompatibilidade de formato. Os nomes legados da ponte, do evento e da propriedade `admob.rewardedInterstitialUnitId` são mantidos por compatibilidade; eles não determinam o formato carregado pelo SDK. O anúncio App Open usa outro bloco e outra API, portanto seu funcionamento não valida o vídeo premiado.

Aplicação reproduzível da atualização no projeto companheiro:

```text
python scripts/configure-android-rewards.py --android-root CAMINHO_DO_PROJETO_ANDROID
```

O script atualiza a ponte antiga quando necessário, troca o carregador para `RewardedAd` e impede sobreposição entre o vídeo premiado e o anúncio App Open ao retornar ao aplicativo. É seguro executá-lo novamente. A atualização reproduzível fica versionada neste repositório, e o projeto Android companheiro está em `../app-keep-english`.

Depois, execute `build-release.ps1` no projeto Android para gerar um novo APK/AAB com versão incrementada. É necessário instalar o APK atualizado ou publicar o AAB e atualizar o aplicativo pela Play Store; publicar apenas o site não altera o SDK Android instalado.

## Configuração do AdMob e servidor

1. Configure o App ID e o bloco de abertura do app no projeto Android nativo. Esses IDs não são usados pela interface web.
2. Configure `ADMOB_REWARDED_AD_UNIT_ID` no servidor com o bloco completo `ca-app-pub-8691674404508428/3623110189`. O Google envia o identificador numérico `3623110189` em `ad_unit` no callback SSV. O servidor aceita esse identificador ou o ID completo exato configurado, sempre após verificar a assinatura.
3. No bloco **Premiado** do AdMob, configure a URL de verificação de servidor: `https://keep-english.vercel.app/api/ads/admob/ssv`.
   Para **Verificar URL**, deixe **ID do usuário** e **Dados personalizados** vazios. Uma chamada assinada pelo Google, com o bloco correto e data válida, recebe HTTP 200 sem conceder recompensa quando não contém `custom_data`. Isso permite verificar e salvar a URL no painel. No app, a ponte sempre envia o UUID da solicitação; somente uma solicitação existente, válida e vinculada à conta pode liberar um teste. Dados personalizados fictícios são rejeitados.
4. Publique a migração PostgreSQL incluída. O comando `vercel-build` já aplica migrações antes do build.
5. Valide um anúncio real no Android atualizado e o recebimento da confirmação assinada do Google. IDs de teste e testes com chaves locais não comprovam essa configuração externa.

O callback verifica assinatura ECDSA SHA-256 usando as chaves públicas do Google, o bloco permitido, data e identificador único de transação. A solicitação pertence à conta autenticada e ao último teste e vence ao terminar o intervalo normal. A recompensa é consumida uma única vez na mesma transação que grava o resultado do teste. Ela não dispensa palavras salvas nem meta concluída. Solicitações e recompensas são apagadas em cascata na exclusão da conta.

Se a confirmação demorar, o app mostra uma mensagem e mantém o intervalo normal. Uma confirmação posterior ainda pode ser consultada enquanto a solicitação estiver válida. Nenhum vídeo fictício ou clique isolado libera acesso.

## Privacidade e classificação

Fonte única de privacidade e termos: `src/features/auth/content/legal-documents.json`. Classificação informada pelo responsável: Livre no Brasil. Isso não substitui a declaração de público-alvo na Play Console nem os cuidados aplicáveis a crianças e adolescentes. Nenhuma configuração infantil ou de consentimento foi presumida a partir da classificação.

## Resultado do teste

Ao salvar o último resultado com sucesso, o app mostra o resumo do teste com acertos, erros, nota e intervalo até o próximo teste. Esses valores vêm da resposta validada do servidor. O botão **Finalizar e ver desempenho** leva a `/testes`, que contém o gráfico e o histórico. Uma falha ao salvar mantém o usuário na última pergunta para permitir nova tentativa.

Fontes oficiais consultadas em 30/11/2026:

- https://developers.google.com/admob/android/rewarded
- https://developers.google.com/admob/android/ssv
- https://developers.google.com/admob/android/privacy/play-data-disclosure
- https://support.google.com/googleplay/android-developer/answer/9898843
- https://support.google.com/googleplay/android-developer/answer/9867159
