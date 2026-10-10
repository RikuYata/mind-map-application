# ADR 0012: AWSリソース操作はIAM Identity Center、EC2実行権限は専用ロールに分離する

- Status: Accepted
- Date: 2026-10-04

## Context

- 本番環境ではEC2、Aurora PostgreSQL、SESを利用する。
- AWSリソースを作成・管理する人間の認証情報と、EC2上のアプリケーションがAWS APIを呼び出す権限は、目的とライフサイクルが異なる。
- アプリケーションはSES v2 APIからパスワードリセットメールを送信する。
- 現在のAurora接続はアプリケーション用DBユーザーと接続文字列を使い、IAMデータベース認証は使用しない。

## Decision

1. AWSリソースの作成・管理にはIAM Identity Centerを使用する。
   - 人間ごとのユーザーまたはグループにPermission Setを割り当てる。
   - IAMユーザーの長期アクセスキーを日常の管理作業に使用しない。
   - Permission SetはEC2、VPC、RDS/Aurora、SESの作成・設定に必要な権限に限定する。
   - EC2へ実行ロールを割り当てるための `iam:PassRole` は、対象ロールとEC2サービスに限定する。初期ロール作成に追加のIAM操作が必要な場合も、対象ロールに限定し、IAM全体を操作できる権限は付与しない。
   - Identity Centerの初期設定など避けられない場合を除き、ルートユーザーを日常作業に使用しない。MFAを有効にする。
2. EC2アプリケーション用に専用IAMロール `MindMapEc2AppRole` を作成し、EC2インスタンスプロファイルを通じて割り当てる。
   - ロールの信頼先はEC2サービスとする。
   - アプリケーションが必要とするSES送信権限だけを付与する。
   - Auroraは現在DB接続文字列で接続するため、このロールにAuroraのIAM認証権限は付与しない。
3. SES送信ポリシーの推奨名は `MindMapEc2SesSendEmailPolicy` とする。
   - `ses:SendEmail` のみを許可し、Resourceは送信元の検証済みSES identity、AWSアカウント、利用リージョンに限定する。
   - Resource ARNの形式は `arn:aws:ses:<REGION>:<ACCOUNT_ID>:identity/<VERIFIED_IDENTITY>` とする。
   - このポリシーは `MindMapEc2AppRole` にアタッチする。
4. 作業者側の `iam:PassRole` ポリシーの推奨名は `MindMapEc2PassRolePolicy` とする。
   - このポリシーはEC2実行ロールではなく、Identity CenterのPermission Setに設定する。
   - Resourceは `MindMapEc2AppRole` のARNに限定し、`iam:PassedToService` が `ec2.amazonaws.com` の場合だけ許可する。
5. AWS上の推奨リソース名は以下とする。
   - EC2実行ロール: `MindMapEc2AppRole`
   - EC2実行ロールにアタッチするSESポリシー: `MindMapEc2SesSendEmailPolicy`
   - 作業者Permission Setに設定するPassRoleポリシー: `MindMapEc2PassRolePolicy`

## Consequences

### Positive

- 人間の作業権限とアプリケーション実行権限を分離できる。
- EC2に長期アクセスキーを保存せずにSES APIを利用できる。
- SES送信以外のAWS権限をEC2に与えず、権限範囲を明確にできる。
- 推奨名により、ポリシーの用途と付与先を識別しやすい。

### Negative

- EC2実行ロールの初回作成とIdentity CenterのPermission Set設定が必要になる。
- EC2、Aurora、SESの構築権限を持つPermission Setの管理が必要になる。

## Rollout Plan

1. IAM Identity Centerを有効化し、管理者ユーザーまたはグループとPermission Setを用意する。
2. Permission Setを対象AWSアカウントに割り当て、必要なEC2・VPC・RDS/Aurora・SES操作と、対象ロールに限定した `iam:PassRole` を設定する。
3. `MindMapEc2AppRole` をEC2信頼ポリシー付きで作成する。
4. `MindMapEc2SesSendEmailPolicy` を作成し、実際のリージョンと検証済み送信元identityに限定してロールへアタッチする。
5. EC2の起動時または起動後にインスタンスプロファイルとしてロールを割り当てる。
6. アプリケーションの `AWS_REGION` と `SES_FROM_EMAIL` を設定し、EC2のロール認証でSES送信できることを確認する。EC2上にAWSアクセスキーを配置しない。
7. 構築完了後、初期構築用の広い権限が残っていないことを確認し、Permission Setを必要最小限に見直す。
