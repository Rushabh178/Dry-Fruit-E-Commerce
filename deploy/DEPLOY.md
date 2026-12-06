# Deploy NutriGold on one EC2 box (Docker Compose)

Runs MongoDB, the API and the website (Caddy, automatic HTTPS) on one instance. Images go to S3. Daily DB backups go to S3.

## 1. S3 bucket (images + backups)
1. S3 → **Create bucket** (e.g. `nutrigold-test-123`), same region as EC2.
2. Uncheck **Block all public access → "Block public access to buckets and objects granted through new public bucket policies"** (leave the other three checked). Then add this **bucket policy** (only product / banner / proof images under `s3/` are public; backups stay private):
```json
{ "Version": "2012-10-17", "Statement": [{
  "Sid": "PublicReadImages", "Effect": "Allow", "Principal": "*",
  "Action": "s3:GetObject", "Resource": "arn:aws:s3:::YOUR_BUCKET/s3/*" }] }
```
3. Delivery-proof photos live under `s3/delivery-proofs/` with random names (readable only if you know the URL).

## 2. IAM role for the instance (no AWS keys in .env)
IAM → Roles → Create role → **EC2** → create this inline policy → name it `nutrigold-ec2`:
```json
{ "Version": "2012-10-17", "Statement": [
  { "Effect": "Allow", "Action": ["s3:PutObject","s3:DeleteObject"], "Resource": "arn:aws:s3:::YOUR_BUCKET/s3/*" },
  { "Effect": "Allow", "Action": ["s3:PutObject"], "Resource": "arn:aws:s3:::YOUR_BUCKET/backups/*" },
  { "Effect": "Allow", "Action": ["s3:PutObject","s3:GetObject"], "Resource": "arn:aws:s3:::YOUR_BUCKET/finance-documents/*" } ] }
```

## 3. EC2 instance
- Amazon Linux 2023, `t3.small` (2 GB RAM; `t3.micro` is tight with MongoDB), 20 GB disk, attach the `nutrigold-ec2` role.
- Security group: inbound **22** (your IP only), **80** and **443** (anywhere). Do **not** open 27017 or 5000.
- Allocate an **Elastic IP** and attach it (so the address never changes).
- Free test domain: https://www.duckdns.org → create `your-name.duckdns.org` → point it at the Elastic IP.

## 4. Install Docker and run
```bash
sudo dnf install -y docker git && sudo systemctl enable --now docker
sudo usermod -aG docker ec2-user && newgrp docker
sudo mkdir -p /usr/local/lib/docker/cli-plugins
sudo curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 -o /usr/local/lib/docker/cli-plugins/docker-compose
sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

git clone <your repo> app && cd app
cp deploy/.env.example .env && nano .env      # fill in every value (SITE_ADDRESS = your duckdns name)
docker compose up -d --build
docker compose exec api npm run seed:admin    # create the super admin (see server/.env.example for its variables)
```
Open `https://your-name.duckdns.org`. First start takes a minute while the certificate is issued.

## 5. Things to update once the domain exists
- **Google OAuth console**: add `https://your-name.duckdns.org` to *Authorized JavaScript origins*.
- **Razorpay**: use test keys while testing.
- **Firebase** (if used): add the domain under *Authentication → Authorized domains*.

## 6. Backups
```bash
sudo dnf install -y awscli || true            # preinstalled on Amazon Linux 2023
crontab -e   →   0 3 * * * cd /home/ec2-user/app && ./deploy/backup.sh >> backup.log 2>&1
```
Restore command is at the bottom of `deploy/backup.sh`.

## Everyday commands
```bash
docker compose logs -f api         # API logs
docker compose up -d --build       # deploy new code after git pull
docker compose down                # stop (data stays in volumes)
```

## Notes
- `.env` is read only on the server and is gitignored. If a secret was ever committed, rotate it.
- With `S3_BUCKET` unset the API falls back to Cloudinary, and to local `uploads/` for delivery photos.
- Old images stay on Cloudinary and keep working; new uploads go to S3.
- Stop paying: stop/terminate the instance and release the Elastic IP when you finish testing.
