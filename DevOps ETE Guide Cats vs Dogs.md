# DevOps ETE Guide: Cats vs Dogs

MCA523-5. One app, one repo, all questions. Do in this order: Setup → Q3 → Q1a → Q1b → Q2a → Q2b. Check your exam rules allow AI help.

**UBUNTU** = Ubuntu (WSL) terminal. **WINDOWS** = PowerShell. **SHOT** = take screenshot (show command + output).

## 0. Setup

**WINDOWS** (run as admin, restart after):

```powershell
wsl --install -d Ubuntu-24.04
winget install Docker.DockerDesktop
```

Docker Desktop → Settings → Resources → WSL Integration → turn on Ubuntu-24.04. Make account on Docker Hub, make access token (Read & Write).

**UBUNTU** (replace yourdockerid):

```bash
sudo apt update && sudo apt install -y git curl nodejs npm gh
curl -LO "https://dl.k8s.io/release/$(curl -Ls https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install kubectl /usr/local/bin/kubectl
curl -LO https://github.com/kubernetes/minikube/releases/latest/download/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
echo "export DU=yourdockerid" >> ~/.bashrc && source ~/.bashrc
mkdir -p ~/catsdogs/{k8s,chart/templates,monitoring,.github/workflows} && cd ~/catsdogs
```

Make files with `nano filename` (save Ctrl+O, exit Ctrl+X). All paths inside `~/catsdogs`.

## Q3. Node app, Git, Actions, Compose

### 3.1 App files

`server.js`

```javascript
const express = require("express");
const client = require("prom-client");
const { MongoClient } = require("mongodb");

const VERSION = "v1";
const app = express();
const memory = { cats: 0, dogs: 0 };
let votes;

client.collectDefaultMetrics();
const requests = new client.Counter({ name: "http_requests_total", help: "Total requests", labelNames: ["status"] });

app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
  res.on("finish", () => requests.inc({ status: res.statusCode }));
  next();
});

async function count() {
  if (!votes) return memory;
  const result = { cats: 0, dogs: 0 };
  for (const doc of await votes.find().toArray()) result[doc._id] = doc.total;
  return result;
}

app.get("/", async (req, res) => {
  const total = await count();
  res.send(`<h1>${process.env.APP_TITLE || "Cats vs Dogs"} ${VERSION}</h1>
  <form method="post" action="/vote">
  <button name="pet" value="cats">Cats ${total.cats}</button>
  <button name="pet" value="dogs">Dogs ${total.dogs}</button>
  </form>`);
});

app.post("/vote", async (req, res) => {
  const { pet } = req.body;
  if (!Object.hasOwn(memory, pet)) return res.sendStatus(400);
  if (votes) await votes.updateOne({ _id: pet }, { $inc: { total: 1 } }, { upsert: true });
  else memory[pet]++;
  res.redirect("/");
});

app.get("/health", (req, res) => res.send("ok"));

app.get("/metrics", async (req, res) => {
  res.type(client.register.contentType).send(await client.register.metrics());
});

app.get("/stress", (req, res) => {
  const end = Date.now() + 200;
  while (Date.now() < end);
  res.send("done");
});

async function start() {
  if (process.env.MONGO_URL) {
    const mongo = await MongoClient.connect(process.env.MONGO_URL);
    votes = mongo.db().collection("votes");
  }
  app.listen(3000, () => console.log("listening on 3000"));
}

if (require.main === module) start();
module.exports = app;
```

`test.js`

```javascript
const test = require("node:test");
const assert = require("node:assert");
const app = require("./server");

test("health returns ok", async () => {
  const server = app.listen(0);
  const res = await fetch(`http://localhost:${server.address().port}/health`);
  assert.strictEqual(await res.text(), "ok");
  server.close();
});
```

`Dockerfile`

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

`docker-compose.yml`

```yaml
services:
  web:
    build: .
    image: ${DU}/catsdogs:v1
    ports:
      - "3000:3000"
    environment:
      MONGO_URL: mongodb://mongo:27017/pets
    depends_on:
      - mongo
    restart: on-failure
    networks:
      - petnet
  mongo:
    image: mongo:7
    volumes:
      - mongodata:/data/db
    networks:
      - petnet
volumes:
  mongodata:
networks:
  petnet:
```

`.github/workflows/ci.yml`

```yaml
name: CI
on: push
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm run build
```

**UBUNTU**:

```bash
npm init -y
npm install express@4 prom-client@15 mongodb@6
npm pkg set scripts.build="node --check server.js" scripts.test="node --test"
printf "node_modules\n" | tee .gitignore .dockerignore
npm test
```

### 3.2 Git + PR

**UBUNTU** (use your name and email):

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git init -b main
git add . && git commit -m "Initial app"
gh auth login
gh repo create catsdogs-devops --public --source=. --push
git checkout -b feature/subtitle
sed -i 's|</form>`|</form><p>Vote for your favourite</p>`|' server.js
git commit -am "Add subtitle"
git push -u origin feature/subtitle
gh pr create --base main --title "Add subtitle" --body "Adds subtitle to home page"
```

- **SHOT 1**: `git config --list` and `git remote -v`.
- **SHOT 2**: open PR page in browser.

Click **Merge pull request** on GitHub.

- **SHOT 3**: PR shows Merged.
- **SHOT 4**: Actions tab → green CI run, steps expanded.

### 3.3 Docker Hub + Compose

**UBUNTU** (paste token as password):

```bash
git checkout main && git pull
docker login -u $DU
docker compose build
docker push $DU/catsdogs:v1
docker compose up -d
docker compose ps
docker network ls
docker volume ls
```

**WINDOWS** browser: `http://localhost:3000`, click vote buttons. Then **UBUNTU**:

```bash
docker compose down && docker compose up -d
```

Refresh. Votes still there = storage works.

- **SHOT 5**: build + push output.
- **SHOT 6**: Docker Hub page showing v1 tag.
- **SHOT 7**: `docker compose ps`, network ls, volume ls.
- **SHOT 8**: app with votes before and after restart.

```bash
docker compose down
```

## Q1a. Kubernetes deploy

`k8s/deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: catsdogs
spec:
  replicas: 2
  selector:
    matchLabels:
      app: catsdogs
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: catsdogs
    spec:
      containers:
        - name: web
          image: DOCKERUSER/catsdogs:v1
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef:
                name: catsdogs-config
                optional: true
            - secretRef:
                name: catsdogs-secret
                optional: true
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 256Mi
          readinessProbe:
            httpGet:
              path: /health
              port: 3000
            timeoutSeconds: 5
```

`k8s/service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: catsdogs
  labels:
    app: catsdogs
spec:
  type: NodePort
  selector:
    app: catsdogs
  ports:
    - name: http
      port: 80
      targetPort: 3000
```

**UBUNTU**:

```bash
sed -i "s/DOCKERUSER/$DU/g" k8s/deployment.yaml
minikube start --driver=docker --container-runtime=containerd --cpus=4 --memory=6g
kubectl apply -f k8s/deployment.yaml -f k8s/service.yaml
kubectl rollout status deployment/catsdogs
kubectl get pods
kubectl get deployments
kubectl get svc
```

- **SHOT 9**: the three get outputs.

```bash
kubectl scale deployment catsdogs --replicas=4
kubectl get pods
kubectl get deployments
```

- **SHOT 10**: 4/4 ready.

```bash
sed -i 's/VERSION = "v1"/VERSION = "v2"/' server.js
docker build -t $DU/catsdogs:v2 . && docker push $DU/catsdogs:v2
kubectl set image deployment/catsdogs web=$DU/catsdogs:v2
kubectl rollout status deployment/catsdogs
kubectl rollout history deployment/catsdogs
kubectl describe deployment catsdogs
kubectl port-forward svc/catsdogs 8080:80
```

**WINDOWS** browser: `http://localhost:8080`. Ctrl+C after.

- **SHOT 11**: set image + rollout status + history.
- **SHOT 12**: describe showing image v2 and limits.
- **SHOT 13**: browser shows v2.

## Q1b. Job, CronJob, ConfigMap, Secret, Helm

`k8s/job.yaml`

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: catsdogs-init
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: init
          image: busybox:1.36
          command: ["sh", "-c", "echo Initialising vote data; date; echo Done"]
```

`k8s/cronjob.yaml`

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: catsdogs-cleanup
spec:
  schedule: "*/2 * * * *"
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: cleanup
              image: busybox:1.36
              command: ["sh", "-c", "date; find /tmp -type f -mmin +60 -delete; echo Cleanup done"]
```

`k8s/configmap.yaml`

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: catsdogs-config
data:
  APP_TITLE: "Cats vs Dogs Arena"
```

`k8s/secret.example.yaml` (submit this, do NOT apply)

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: catsdogs-secret
type: Opaque
stringData:
  DB_USER: CHANGE_ME
  DB_PASSWORD: CHANGE_ME
```

**UBUNTU**:

```bash
kubectl apply -f k8s/job.yaml -f k8s/cronjob.yaml -f k8s/configmap.yaml
kubectl create secret generic catsdogs-secret --from-literal=DB_USER=demo --from-literal=DB_PASSWORD='Sample-Only-123'
kubectl rollout restart deployment/catsdogs
kubectl rollout status deployment/catsdogs
kubectl exec deploy/catsdogs -- printenv APP_TITLE DB_USER
kubectl describe secret catsdogs-secret
```

Wait 3 min, then:

```bash
kubectl get jobs
kubectl get cronjobs
kubectl logs job/catsdogs-init
```

- **SHOT 14**: printenv + describe secret (values hidden).
- **SHOT 15**: get jobs, get cronjobs, logs.

`chart/Chart.yaml`

```yaml
apiVersion: v2
name: catsdogs
version: 0.1.0
appVersion: "v2"
```

`chart/values.yaml`

```yaml
replicas: 2
image: DOCKERUSER/catsdogs:v2
title: Cats vs Dogs Helm
```

`chart/templates/deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-web
spec:
  replicas: {{ .Values.replicas }}
  selector:
    matchLabels:
      app: {{ .Release.Name }}-web
  template:
    metadata:
      labels:
        app: {{ .Release.Name }}-web
    spec:
      containers:
        - name: web
          image: {{ .Values.image }}
          env:
            - name: APP_TITLE
              value: {{ .Values.title | quote }}
```

`chart/templates/service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: {{ .Release.Name }}-web
spec:
  selector:
    app: {{ .Release.Name }}-web
  ports:
    - port: 80
      targetPort: 3000
```

**UBUNTU**:

```bash
sed -i "s/DOCKERUSER/$DU/g" chart/values.yaml
helm lint chart
helm install pets ./chart -n helm-demo --create-namespace
sed -i 's/title: .*/title: Cats vs Dogs Helm Upgraded/' chart/values.yaml
helm upgrade pets ./chart -n helm-demo
kubectl -n helm-demo rollout status deployment/pets-web
helm list -n helm-demo
helm history pets -n helm-demo
kubectl -n helm-demo port-forward svc/pets-web 8081:80
```

- **SHOT 16**: helm list + helm history (2 revisions).
- **SHOT 17**: `http://localhost:8081` shows upgraded title.

## Q2a. CI/CD pipeline

GitHub cloud cannot reach your minikube, so deploy job runs on your Ubuntu (self-hosted runner).

GitHub repo → Settings → Actions → Runners → New self-hosted runner → Linux x64. Run the shown commands in **UBUNTU** inside `~/actions-runner` (not inside repo). Keep `./run.sh` running in its own tab.

- **SHOT 18**: runner shows Idle.

`.github/workflows/cicd.yml`

```yaml
name: CICD
on:
  push:
    branches: [main]
jobs:
  build-test-push:
    runs-on: ubuntu-latest
    env:
      IMAGE: ${{ secrets.DOCKERHUB_USERNAME }}/catsdogs
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Build
        run: npm ci && npm run build
      - name: Test
        run: npm test
      - name: Build image
        run: docker build -t $IMAGE:${{ github.sha }} .
      - uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}
      - name: Push image
        run: docker push $IMAGE:${{ github.sha }}
  deploy:
    needs: build-test-push
    runs-on: self-hosted
    steps:
      - name: Deploy
        run: kubectl set image deployment/catsdogs web=${{ secrets.DOCKERHUB_USERNAME }}/catsdogs:${{ github.sha }}
      - name: Verify
        run: |
          kubectl rollout status deployment/catsdogs --timeout=180s
          kubectl get pods
```

**UBUNTU** (new tab, paste values when asked):

```bash
cd ~/catsdogs
gh secret set DOCKERHUB_USERNAME
gh secret set DOCKERHUB_TOKEN
sed -i 's/VERSION = "v2"/VERSION = "v3"/' server.js
git add . && git commit -m "Add CI/CD pipeline and Kubernetes files"
git push
gh run watch
```

When green:

```bash
kubectl get deployment catsdogs -o wide
kubectl port-forward svc/catsdogs 8080:80
```

- **SHOT 19**: secrets page (names only).
- **SHOT 20**: Actions run, both jobs green.
- **SHOT 21**: Test step log + Push step log.
- **SHOT 22**: Docker Hub showing commit-SHA tag.
- **SHOT 23**: get deployment -o wide (new tag).
- **SHOT 24**: browser shows v3.

## Q2b. Monitoring

Open webhook.site in browser, copy your unique URL. Alerts will land there.

`monitoring/values.yaml` (put your URL)

```yaml
prometheus:
  prometheusSpec:
    serviceMonitorSelectorNilUsesHelmValues: false
    ruleSelectorNilUsesHelmValues: false
alertmanager:
  config:
    route:
      receiver: "null"
      group_by: [alertname]
      group_wait: 10s
      routes:
        - receiver: ops
          matchers:
            - team="ops"
    receivers:
      - name: "null"
      - name: ops
        webhook_configs:
          - url: https://webhook.site/YOUR-ID
            send_resolved: true
```

`monitoring/servicemonitor.yaml`

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: catsdogs
spec:
  selector:
    matchLabels:
      app: catsdogs
  endpoints:
    - port: http
      path: /metrics
      interval: 15s
```

`monitoring/rules.yaml`

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: catsdogs-alerts
spec:
  groups:
    - name: catsdogs
      rules:
        - alert: CatsDogsDown
          expr: kube_deployment_status_replicas_available{namespace="default",deployment="catsdogs"} < 1
          for: 30s
          labels:
            severity: critical
            team: ops
          annotations:
            summary: Cats vs Dogs has no available pods
        - alert: CatsDogsHighCPU
          expr: sum(rate(container_cpu_usage_seconds_total{namespace="default",container="web"}[2m])) > 0.5
          for: 1m
          labels:
            severity: warning
            team: ops
          annotations:
            summary: Cats vs Dogs CPU above 0.5 cores
```

**UBUNTU**:

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update
helm install monitoring prometheus-community/kube-prometheus-stack -n monitoring --create-namespace -f monitoring/values.yaml
kubectl apply -f monitoring/servicemonitor.yaml -f monitoring/rules.yaml
kubectl -n monitoring get pods
kubectl -n monitoring get secret monitoring-grafana -o jsonpath="{.data.admin-password}" | base64 -d; echo
```

Wait till all pods Running. One tab each:

```bash
kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090:9090
```

```bash
kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-alertmanager 9093:9093
```

```bash
kubectl -n monitoring port-forward svc/monitoring-grafana 3001:80
```

**WINDOWS** browser: Prometheus `localhost:9090`, Alertmanager `localhost:9093`, Grafana `localhost:3001` (user admin).

- **SHOT 25**: Prometheus → Status → Targets, catsdogs UP.
- **SHOT 26**: Prometheus → Alerts, both rules green.

Grafana → Dashboards → New → Add visualization → Prometheus → Code mode. Make 4 panels:

| Panel | Query |
| --- | --- |
| CPU | `sum by (pod) (rate(container_cpu_usage_seconds_total{namespace="default",container="web"}[2m]))` |
| Memory | `sum by (pod) (container_memory_working_set_bytes{namespace="default",container="web"})` |
| Available pods | `kube_deployment_status_replicas_available{namespace="default",deployment="catsdogs"}` |
| Request rate | `sum(rate(http_requests_total{job="catsdogs"}[1m]))` |

- **SHOT 27**: dashboard, normal state.

**High CPU test**, **UBUNTU**:

```bash
kubectl run load --image=busybox:1.36 --restart=Never -- sh -c 'for i in 1 2 3 4 5 6 7 8; do while true; do wget -qO- http://catsdogs/stress >/dev/null; done & done; wait'
```

Wait 3 to 4 min.

- **SHOT 28**: CatsDogsHighCPU Firing.
- **SHOT 29**: dashboard CPU + request spike.

```bash
kubectl delete pod load
```

**Down test**:

```bash
kubectl scale deployment catsdogs --replicas=0
```

Wait 2 min.

- **SHOT 30**: CatsDogsDown in Alertmanager.
- **SHOT 31**: webhook.site received alert.
- **SHOT 32**: dashboard pods = 0.

```bash
kubectl scale deployment catsdogs --replicas=4
```

- **SHOT 33**: recovered, resolved message on webhook.site.

Save files to repo:

```bash
git add . && git commit -m "Add monitoring" && git push
```

This push runs pipeline again. After last shot: stop `./run.sh`, remove runner in repo Settings (self-hosted runner on public repo is risky).

## Report

Order by question number (1a, 1b, 2a, 2b, 3). For each: Aim → Tools → Files → Commands + screenshots → Observation. Write only what you really saw. Change text below if your result differs.

| Q | Screenshots | Files to include |
| --- | --- | --- |
| 1a | 9–13 | deployment.yaml, service.yaml |
| 1b | 14–17 | job, cronjob, configmap, secret.example, chart folder |
| 2a | 18–24 | cicd.yml |
| 2b | 25–33 | values.yaml, servicemonitor.yaml, rules.yaml |
| 3 | 1–8 | repo link, Docker Hub link, Dockerfile, compose, ci.yml |

**1a observation:** The application was deployed with two replicas and exposed through a Service. It was scaled to four replicas and updated from v1 to v2 using a rolling update. With maxUnavailable set to 0, Kubernetes kept the old Pods serving until new Pods were ready.

**1b observation:** The Job ran once and completed, while the CronJob ran every two minutes. Configuration was supplied through a ConfigMap and credentials through a Secret, without changing the image. The Helm release was installed and then upgraded to revision 2.

**2a observation:** Each push to main triggered the pipeline, which built and tested the application, pushed an image tagged with the commit SHA, and deployed it to Minikube through a self-hosted runner.

**2b observation:** Under load, CPU usage and request rate rose and the CatsDogsHighCPU alert fired. When replicas were set to zero, CatsDogsDown fired and a notification reached the webhook. After scaling back to four replicas, the alert resolved.

**3 observation:** A feature branch was merged through a Pull Request, GitHub Actions built the application, and Docker Compose ran it with MongoDB. Vote data persisted across restarts because of the named volume.
