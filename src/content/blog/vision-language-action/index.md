---
title: "VLA (Vision-Language-Action)"
slug: "vision-language-action"
date: "2026-12-03"
createdAt: "2026-12-03T11:40:09+09:00"
category: "Control"
tags:
  - VLA
  - Robot Learning
  - Action Chunking
  - OpenVLA
  - Flow Matching
  - Robot Manipulation
summary: "영상과 언어를 로봇 행동으로 바꾸는 구조. 행동 토큰, 연속 궤적, 모델별 차이와 시뮬레이션 및 실기 검증."
---

로봇 앞에 파란 블록과 노란 트레이가 있고, 사용자가 “파란 블록을 노란 트레이에 넣어”라고 지시했다고 하자. 로봇은 영상에서 블록과 트레이를 찾고, 그리퍼가 접근할 자세를 구한 뒤, 집고 옮기고 놓아야 한다. **Vision-Language-Action (VLA)** 모델은 영상과 지시를 받아 이 과정에 필요한 행동을 예측하는 로봇 정책이다. 로봇에 따라 행동은 끝단의 짧은 이동과 회전, 다음 관절 목표값, 또는 보행 정책에 넘길 이동 명령으로 표현한다. [RT-2 논문][rt2] [OpenVLA 논문][openvla] [NaVILA 논문][navila]

<figure class="post-figure">

![오른손과 왼손에 각각 카메라를 둔 ALOHA 로봇에서 두 팔로 천을 접고 도구와 물체를 다루는 실제 실험 장면과 모델 구조](./oft-aloha.webp)

<figcaption>OpenVLA-OFT+는 외부 카메라와 두 손목 카메라, 로봇 상태, 작업 지시로 ALOHA 양팔 로봇의 연속 행동을 생성한다. 아래 사진은 논문 저자의 실기 과제다. <a href="https://arxiv.org/html/2502.19645v2#S0.F1">Kim 외, 2025, 그림 1</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

[행동을 만드는 방식](#행동을-만드는-방식), [대표 모델 비교](#대표-모델-비교), [평가 결과 읽기](#평가-결과-읽기)

## 모델의 입력과 출력

한 시점의 관측을 <code>oₜ</code>, 작업 지시를 <code>ℓ</code>이라 하면 정책은 <code>p(Aₜ | oₜ, ℓ)</code>로 표현할 수 있다. <code>Aₜ</code>는 한 스텝의 행동 또는 시간 순서대로 묶은 여러 행동이다. 관측에는 정면과 손목 카메라 영상, 관절 각도, 그리퍼의 현재 벌어짐 등이 들어갈 수 있다. 사용할 센서와 상태 항목은 체크포인트의 입력 형식에 따라 정해진다. [OpenVLA 논문 §3][openvla] [π₀ 논문 §4][pi0]

| 신호 | 블록을 트레이에 넣는 예 |
| --- | --- |
| 영상 | 정면 화면에서 블록과 트레이의 관계를 보고, 손목 화면에서 집기 직전 접촉 위치를 확인 |
| 언어 | 색으로 대상을 구별하고 “넣기”를 목표 상태로 지정 |
| 로봇 상태 | 현재 관절 위치와 그리퍼 상태에서 다음 동작의 기준을 결정 |
| 행동 | 끝단 이동과 회전, 그리퍼 닫기 또는 각 관절에 보낼 목표값 |

행동이 <code>[Δx, Δy, Δz, Δrₓ, Δrᵧ, Δr_z, g]</code>라는 7개 값으로 나오는 설정을 예로 들 수 있다. 첫 세 값은 끝단의 이동량이고, 다음 세 값은 해당 구현이 정한 규약의 회전 증분, 마지막 값은 그리퍼 명령이다. <code>Δx = 0.02</code>가 미터 단위라면 2 cm 이동이다. 어느 방향이 2 cm인지는 좌표계가 정한다. 베이스의 x축과 그리퍼 자신의 x축이 돌아가 있으면 실제 이동 방향도 달라진다. 토큰이나 정규화된 실수는 학습에 사용한 통계로 복원한 뒤 제어기에 전달한다. [OpenVLA 모델과 추론 예제][openvla-code]

<figure class="post-figure">

![OpenVLA에서 RGB 영상과 언어 지시를 인코딩하고 Llama 2가 행동 토큰을 생성해 이동, 회전, 그리퍼 값으로 복원하는 구조](./openvla-architecture.webp)

<figcaption>OpenVLA는 영상 특징과 지시를 하나의 모델에 입력하고, 순서대로 생성한 토큰을 7차원 행동으로 복원한다. <a href="https://arxiv.org/html/2406.09246v3#S3.F2">Kim 외, 2024, 그림 2</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

### 영상과 언어를 연결하는 과정

1. **영상 인코딩**. 이미지 인코더가 픽셀을 특징 벡터로 바꾼다. OpenVLA는 DINOv2와 SigLIP의 특징을 함께 사용한다. 손목을 포함한 여러 시점을 사용하려면 체크포인트가 기대하는 카메라 수와 순서를 맞춘다. [OpenVLA 논문 §3][openvla] [OpenVLA-OFT 논문 §V][oft]
2. **지시 조건화**. “파란 블록”, “노란 트레이”, “넣어” 같은 단서가 영상에 들어 있는 물체, 위치 관계, 목표 동작과 연결된다. 훈련 데이터에서 서로 다른 언어와 행동이 구분돼 있어야 색이나 위치가 바뀌었을 때도 지시가 실제 행동을 바꿀 수 있다. [RT-2 논문 §IV][rt2] [OpenVLA-OFT 언어 지시 평가][oft]
3. **행동 생성과 피드백**. 출력 헤드가 이동량이나 관절 목표를 생성한다. 제어기가 동작을 실행하면 다음 영상과 상태를 읽어 이후 행동을 다시 계산한다. 같은 지시를 넣더라도 이미 블록을 잡은 상태와 그리퍼가 비어 있는 상태에서 다른 출력이 필요하다. [π₀ 논문][pi0] [Real-Time Chunking 논문][rtc]

## 행동을 만드는 방식

### 이산 행동 토큰

**RT-2**는 연속 제어값을 토큰으로 바꿔 시각과 언어를 처리하는 모델의 출력 어휘에서 행동을 생성한다. 로봇 시연과 웹의 영상 및 언어 과제를 함께 학습하는 구성을 실험했다. **OpenVLA**도 이동, 회전 등 각 행동 성분을 이산화한다. 학습 데이터에서 성분별 1백분위수와 99백분위수 사이를 256개 구간으로 나눈다. 추론에서는 생성한 토큰을 연속 수치로 되돌린다. [RT-2 논문][rt2] [OpenVLA 논문 §3.2][openvla]

예를 들어 이동량 범위를 -4 cm부터 +4 cm까지로 정한 단순 예시에서는 8 cm를 256등분한다. 한 구간의 폭은 약 0.31 mm다. 이 값은 표현에서 구별할 수 있는 간격이다. 실제 위치 오차에는 카메라 보정, 정책의 예측 오차, 기구의 유격과 제어 추종 오차도 반영된다.

**FAST**는 여러 시점의 행동을 묶어 각 성분의 시간열을 DCT로 변환한다. 양자화한 계수를 BPE로 압축해 몇 개의 토큰으로 만들고, 추론에서는 토큰을 풀어 짧은 연속 동작을 복원한다. 행동 주기가 짧을수록 비슷한 다음 값을 많이 예측하게 되므로, 시간 방향으로 묶어 압축할 이유가 생긴다. π₀-FAST는 이 방식으로 학습한 토큰 생성 모델이다. [FAST 논문 §4][fast] [openpi 공개 안내][openpi-release]

<figure class="post-figure">

![FAST 논문에서 양팔 로봇으로 천을 접거나 상자를 조립하고 여러 작업대에서 집기 동작을 평가한 사진 모음](./fast-robot-tasks.webp)

<figcaption>FAST 연구의 실기와 시뮬레이션 과제. 물체 집기부터 양팔을 함께 쓰는 조작까지 포함한다. <a href="https://arxiv.org/html/2501.09747v1#S6.F5">Pertsch 외, 2025, 그림 5</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

### 연속 행동을 직접 예측하는 방법

- **회귀와 병렬 디코딩**. OpenVLA-OFT는 모델이 여러 시간 위치의 행동 표현을 한 번에 계산하게 하고, 회귀 헤드가 실수 행동값을 출력하도록 학습한다. 논문의 주요 구성은 L1 손실, 병렬 디코딩, 행동 청크다. 같은 물체를 왼쪽과 오른쪽에서 잡는 것처럼 가능한 동작이 여러 가지여도, 결정론적 회귀 헤드는 한 개의 예측을 내놓는다. 어떤 시연이 학습 데이터에 섞였는지와 관측이 그 선택을 얼마나 구분하는지가 중요하다. [OpenVLA-OFT 논문 §III–IV][oft]
- **Diffusion**. Octo와 RDT-1B 같은 정책은 여러 스텝의 행동을 한 텐서로 보고, 관측과 목표에 조건을 건 뒤 잡음에서 시작해 동작 시퀀스를 반복적으로 복원한다. 조건이 같은 상황에서 복수의 가능한 궤적을 표현할 수 있다. 추론 지연은 모델 크기와 복원 반복 횟수, 실행 장비에 따라 달라진다. [Diffusion Policy 논문][diffusion] [Octo 논문][octo] [RDT-1B 논문][rdt]
- **Flow Matching**. π₀의 행동 전문가(action expert)는 잡음 구간에서 실제 시연 행동 쪽으로 이동하는 벡터장을 학습한다. 설명을 위해 잡음 <code>ε</code>와 정답 청크 <code>A</code> 사이를 <code>Aₛ = (1−s)ε + sA</code>로 두면, 중간 점 <code>Aₛ</code>에서 목표 이동 방향은 <code>A−ε</code>다. 추론에서는 관측과 지시를 조건으로 예측한 방향을 적분해 연속 행동 청크를 만든다. 여기서 <code>s</code>는 생성 과정의 시간이고, 청크 안의 각 행이 실제 로봇의 제어 시점에 대응한다. [π₀ 논문 §4][pi0]

### 행동 청크와 실행 주기

행동 청크(action chunk)는 이후의 여러 제어 스텝을 미리 예측한 묶음이다. 로봇이 <code>20 Hz</code>로 움직이고 모델이 <code>10</code>개 행동을 예측하면, 출력 한 번에 0.5초 분량의 목표값이 생긴다. 그중 앞의 4개만 보내고 새 관측으로 계산하면 0.2초마다 계획을 갱신하는 셈이다. 예측 길이와 실제 실행 길이를 따로 정할 수 있다. [OpenVLA-OFT 논문 §III][oft] [Real-Time Chunking 논문][rtc]

<figure class="post-figure post-figure--diagram">

![50밀리초마다 네 행동을 실행하는 동안 50밀리초 시점에서 추론을 시작해 170밀리초에 완료하고 200밀리초에 새 청크로 전환하는 예시](./action-chunk-timing.webp)

<figcaption>설명용 시간표. 제어 주기가 50 ms이고 새 청크를 만드는 데 120 ms가 걸릴 때, 기존 행동을 수행하는 동안 다음 추론을 시작할 수 있다.</figcaption>
</figure>

추론을 늦게 시작하면 이전 청크를 다 소진한 다음 다음 출력이 올 때까지 기다리게 된다. 미리 시작하는 경우에는 새 추론이 끝나기 전에 이미 실행된 동작을 반영해 두 청크를 이어야 한다. RTC는 이전 청크에서 이미 실행하기로 결정된 부분과 이어질 수 있도록 다음 행동 계산을 제약한다. 확인할 지연은 GPU의 모델 호출 시간뿐 아니라 이미지 취득, 전처리, 원격 통신, 명령 전달을 포함한 관측부터 실행까지의 시간이다. [RTC 연구팀 설명][rtc-demo]

## 시연 데이터와 학습

시연 한 회의 기록에는 지시와 함께 프레임별 영상, 로봇 상태, 그 시점에 조종자가 보낸 명령이 들어간다. 학습 입력이 현재 프레임인데 목표 행동이 한두 프레임 뒤로 어긋나면 접근할 때와 손을 닫을 때의 관계가 흔들린다. 영상의 타임스탬프와 로봇 측정값, 명령의 시각을 수집 단계에서 함께 기록하는 이유다. LeRobotDataset v3.0은 영상과 수치 데이터를 나눠 저장하고, 에피소드 인덱스와 타임스탬프로 같은 시점의 입력을 읽는다. [LeRobotDataset v3.0][lerobot-dataset] [DROID 논문 §III][droid]

<figure class="post-figure">

![Franka Panda 로봇팔에 손목 카메라와 그리퍼가 장착돼 있고 외부 스테레오 카메라, 노트북, 원격 조작 헤드셋이 연결된 DROID 수집 장비](./droid-platform.webp)

<figcaption>DROID의 시연 수집 장비. 옮길 수 있는 테이블에 로봇팔, 손목 카메라, 위치를 조절할 수 있는 외부 카메라를 구성했다. <a href="https://arxiv.org/html/2403.12945v2#S3.F0">Khazatsky 외, 2024, 그림 0</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

| 공개 자료 | 무엇을 모았는가 | 적용할 때 볼 항목 |
| --- | --- | --- |
| [Open X-Embodiment][oxe] | 여러 기관의 조작 시연을 정리한 데이터 묶음. 논문은 22종의 로봇 형태를 다룸 | 데이터셋별 그리퍼 명령, 좌표계, 행동 주기와 개별 이용 조건 |
| [DROID][droid] | 표준화한 Franka 장비를 여러 장소로 가져가 수집한 약 7만 6천 시연, 약 350시간, 564개 장면 | 유사한 로봇 구성에서 배경, 물체, 카메라 위치가 어떻게 바뀌는지 |
| [LeRobotDataset][lerobot-dataset] | 여러 시연 데이터를 읽고 쓰기 위한 저장 형식과 라이브러리 | 에피소드 구분, 카메라별 영상 시각, 상태와 행동의 열 이름 및 크기 |

<figure class="post-figure">

![주방, 사무실, 실험실, 침실 등 여러 장소에 같은 형태의 로봇팔을 옮겨 시연한 DROID 장면 모음](./droid-scenes.webp)

<figcaption>DROID에서 촬영 환경이 바뀌는 예. 같은 로봇팔을 쓰면서 상대적으로 광범위한 배경과 작업대를 수집했다. <a href="https://arxiv.org/html/2403.12945v2#A2.F10">Khazatsky 외, 2024, 그림 10</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

### 사전학습과 로봇별 적응

1. **사전학습**. 행동 복제(Behavior Cloning)는 관측과 지시가 주어졌을 때 시연에 기록된 행동의 가능성을 높이도록 학습하는 방식이다. 행동 토큰을 쓰면 교차 엔트로피, 연속 회귀는 L1, Diffusion과 Flow Matching은 각 방식에 맞춘 생성 목적함수를 쓴다. OpenVLA는 Open X-Embodiment의 약 97만 시연으로 사전학습했고, Octo는 약 80만 시연을 사용했다. [OpenVLA 논문][openvla] [Octo 논문][octo]
2. **로봇과 작업에 맞춘 미세조정**. 같은 블록 집기라도 카메라 위치, 좌표계, 그리퍼 형태가 달라지면 입력의 모양과 유효한 행동 범위가 바뀐다. 새 장비의 관측과 행동 형식을 정의하고 그 장비에서 모은 시연으로 정책을 적응시킨다. OpenVLA와 OFT가 사용한 LoRA는 사전학습 가중치에 저랭크 갱신을 학습하는 방법이다. [OpenVLA 논문 §5][openvla] [OpenVLA-OFT 프로젝트][oft-demo]
3. **롤아웃과 교정**. 실행 중 그리퍼가 블록을 놓치면 이후 화면은 성공 시연에 드물게 등장하는 상태가 된다. 잘못 집은 블록을 다시 접근해 잡는 시연이나, 실행 도중 사람이 교정한 기록을 더할 수 있다. π*₀.₆의 RECAP은 시연과 로봇의 자체 실행 기록, 교정 데이터를 모은 뒤 가치 모델을 이용해 정책을 개선한 연구다. [Physical Intelligence, RECAP][recap]

사람의 영상은 손과 물체의 관계를 대량으로 담을 수 있다. 특정 로봇에 필요한 관절 명령은 사람 영상에서 그대로 읽을 수 없으므로, 모델마다 영상 사전학습, 동작 재표현, 로봇 시연을 이용한 적응 방법을 다르게 구성한다. NVIDIA의 GR00T N1 연구에서는 실제 로봇 시연, 사람 영상, 합성 데이터의 역할을 구분해 설명한다. [GR00T N1 논문 §2–3][groot-n1]

## 대표 모델 비교

모델을 고를 때는 논문에 나온 이름과 함께 **출력이 무엇인지**, **어느 로봇에서 평가했는지**, **같은 설정을 재현할 수 있는지**를 읽는다. 양팔 조작용 모델도 행동을 토큰이나 연속 값으로 만들 수 있으므로, 아래에서 설명하는 출력 방식과 적용 범위는 서로 겹칠 수 있다.

### 조작 정책과 행동 생성 방식

| 모델 | 행동을 만드는 방식 | 살펴볼 내용 |
| --- | --- | --- |
| [RT-1][rt1] | 지시와 카메라 관측을 받아 이산 제어값을 예측하는 Robotics Transformer | 실제 로봇 조작 데이터로 학습하는 초기 사례 |
| [RT-2][rt2] | VLM 출력 어휘에 행동 토큰을 포함해 자동회귀 생성 | 웹의 시각 및 언어 학습과 로봇 행동 학습의 결합 |
| [OpenVLA][openvla] | 7B 모델의 행동 토큰을 끝단 이동과 회전, 그리퍼 값으로 복원 | 공개 가중치와 학습 코드, 데이터셋별 역정규화 통계 |
| [OpenVLA-OFT][oft] | 여러 행동을 병렬 디코딩하고 회귀 헤드에서 연속값 출력 | 기본 모델에 추가한 구성별 효과와 ALOHA 실기 평가 |
| [Octo][octo] | 지시 또는 목표 이미지, 관측을 조건으로 하는 Diffusion 행동 헤드 | 여러 로봇 시연으로 사전학습한 뒤 새 입력과 출력 규격에 적응 |
| [RDT-1B][rdt] | Diffusion Transformer로 연속 조작 행동 생성 | 고차원 양팔 행동과 양손 협응 사례 |
| [π₀][pi0] / [π₀-FAST][fast] | π₀는 Flow Matching 행동 전문가, FAST 버전은 압축한 행동 토큰을 생성 | 같은 계열에서 연속 생성과 토큰 생성을 비교할 수 있는 사례 |
| [SmolVLA][smolvla] | 약 4억 5천만 파라미터 모델에 Flow Matching 행동 헤드를 사용 | LeRobot으로 공개 체크포인트를 적응시키고 비동기로 실행하는 경로 |

<figure class="post-figure">

![Octo 논문에서 WidowX, UR5, RT-1 로봇과 각 기관의 조작 장비로 평가한 작업대 사진](./octo-robot-platforms.webp)

<figcaption>Octo 실기 평가에 쓰인 서로 다른 로봇과 작업대. 초기 가중치로 수행한 평가와 추가 미세조정을 거친 평가가 함께 제시돼 있다. <a href="https://arxiv.org/html/2405.12213v2#S3.F3">Octo Model Team, 2024, 그림 3</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

### 장기 작업, 전신 제어, 이동

| 모델 또는 시스템 | 다루는 문제 | 공개 자료에서 볼 수 있는 구성 |
| --- | --- | --- |
| [π₀.₅][pi05] / [π₀.₇][pi07] | 낯선 환경에서 이어지는 여러 조작 단계 | π₀.₅는 상위 서브태스크와 연속 제어를 함께 다룬다. π₀.₇ 연구는 언어 지시와 목표 이미지 등을 이용한 조작과 기술 조합을 평가한다. |
| [Isaac GR00T N1.7][groot17] | 휴머노이드와 여러 로봇 형태의 행동 정책 | Cosmos-Reason2-2B 기반 시각 및 언어 모델과 Flow Matching 행동 헤드를 결합한다. |
| [Gemini Robotics 2][gemini2] | 로봇의 물리적 추론과 실제 행동 | DeepMind는 직접 동작을 생성하는 VLA, 로봇 추론 모델 Gemini Robotics-ER 2, 기기 내 실행 모델을 각각 공개 설명한다. |
| [Helix 02][helix02] / [Helix 2.5][helix25] | 이동, 균형과 양손 조작을 포함하는 전신 작업 | Helix 02의 전신 목표를 추종하는 제어 구조와, Helix 2.5의 새로운 가정 환경 실험을 확인할 수 있다. |
| [NaVILA][navila] | 언어 지시를 따르는 사족보행 로봇 내비게이션 | 영상과 지시에서 중간 이동 명령을 예측하고 실제 걸음은 시각 기반 보행 정책이 수행한다. |
| [DreamZero][dreamzero] | 앞으로 관측할 장면과 운동이 함께 맞아야 하는 제어 | 영상 모델을 바탕으로 미래 영상과 행동을 공동 생성하는 World Action Model 연구다. |

<figure class="post-figure">

![Fourier GR-1 휴머노이드가 양손으로 작업대의 그릇, 용기와 물체를 조작한 GR00T N1 실험 장면](./groot-real-robots.webp)

<figcaption>초기 GR00T N1 논문의 실제 GR-1 로봇 실험. 사진은 사전학습 정책과 과제별 적응 정책에서 보고한 결과다. <a href="https://arxiv.org/html/2503.14734v2#S4.F8">Bjorck 외, 2025, 그림 8</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

**사족보행에서는 행동의 단위가 달라진다.** NaVILA는 카메라 영상에서 지시와 맞는 진행 방향을 찾아 “75 cm 앞으로” 같은 중간 이동 명령을 만든다. 보행 정책은 그 명령과 현재 관측을 받아 다리 관절을 제어한다. 로봇팔의 그리퍼 명령과는 출력 공간이 다르고, 내비게이션 평가에서는 도착 판정, 경로 길이, 보행 중 장애물과의 관계를 함께 본다. 연구팀은 시뮬레이션 평가와 Go2 실기 사례를 공개했다. [NaVILA 논문][navila] [NaVILA 프로젝트][navila-demo]

<figure class="post-figure">

![NaVILA 연구에서 보행 로봇이 지시를 따라 실내 복도와 야외 계단 및 보도를 이동한 실기 사진](./navila-go2.webp)

<figcaption>NaVILA 저자의 실환경 배치 사례. 로봇에 보낸 언어 지시와 실제 이동 장면을 함께 제시했다. <a href="https://arxiv.org/html/2412.04453v2#S3.F7">Cheng 외, 2025 개정판, 그림 7</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

**World Action Model**은 추정한 미래 화면도 함께 사용한다. DreamZero는 한 관측에 대해 미래 영상과 로봇 행동을 공동 생성한다. 영상 속 그리퍼의 이동과 실제 행동의 방향이 함께 맞도록 학습하는 접근이다. 확대된 이미지가 그럴듯한지와 실제 로봇이 지시를 완료하는지는 각각 평가한다. [DreamZero 논문][dreamzero]

<figure class="post-figure">

![DreamZero가 미래 로봇 동작을 표현하는 영상 프레임과 대응하는 행동을 함께 예측한 논문 예시](./dreamzero-video-action.webp)

<figcaption>DreamZero의 두 작업 예시. 위쪽은 실기에서 행동을 실행한 영상이고, 아래쪽은 모델이 행동과 함께 생성한 미래 영상이다. <a href="https://arxiv.org/html/2602.15922v1#S1.F2">Ye 외, 2026, 그림 2</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

## 평가 결과 읽기

**LIBERO**는 시뮬레이터에서 배치, 물체, 목표, 길게 이어지는 작업을 바꿔가며 조작 정책을 평가한다. 논문이나 레포에서 자주 보는 네 평가 묶음은 Spatial, Object, Goal과 LIBERO-10(Long)이다. **LIBERO-Plus**는 카메라 시점이나 조명, 지시 등 여러 변화를 주어 같은 정책이 어느 조건에서 약해지는지 조사한다. [LIBERO 논문][libero] [LIBERO-Plus 논문][libero-plus]

<figure class="post-figure">

![LIBERO의 Spatial, Object, Goal, Long 과제 각각에서 시뮬레이션 로봇팔이 물체와 용기를 조작하는 화면](./libero-suites.webp)

<figcaption>OpenVLA-OFT 연구에서 사용한 LIBERO 과제 예. 시뮬레이션 화면 네 묶음에 각각 두 과제를 표시했다. <a href="https://arxiv.org/html/2502.19645v2#S5.F3">Kim 외, 2025, 그림 3</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

### OpenVLA-OFT 결과의 조건

같은 외부 카메라 영상과 지시를 입력하는 조건에서, 논문의 LIBERO 네 묶음 평균 성공률은 기본 OpenVLA 76.5%, 병렬 디코딩과 행동 청크 적용 90.2%, 여기에 연속 L1 회귀를 쓴 OFT 95.3%였다. 손목 카메라 등을 추가한 OFT 구성에서 97.1%를 보고했다. 해당 수치는 LIBERO 시뮬레이션 결과이며, 표는 실패 시연을 걸러낸 학습 데이터를 사용한 항목을 따로 표시한다. [OpenVLA-OFT 논문 표 I][oft]

A100의 별도 추론 실험에서 기본 구성은 호출당 약 240 ms에 한 행동, 외부 영상 한 장을 사용한 연속 L1 회귀 구성은 약 73 ms에 8개 행동을 계산했다. 이때 초당 생성한 행동은 4.2개에서 109.7개로 늘었다. 모델이 초당 **생성한** 행동 수와 실기 제어기가 초당 **실행한** 명령 수를 각각 기록하면, 논문의 26배 처리량이 실제 제어 주기와 어떤 관계인지 확인할 수 있다. [OpenVLA-OFT 논문 표 II][oft]

### 실기에서 관찰할 실패

<figure class="post-figure">

![양팔 로봇이 그릇 놓기에 실패한 뒤 작업을 이어가는 경우와 숟가락으로 재시도하는 경우를 시간 순서로 보여주는 두 시퀀스](./oft-recovery-rollouts.webp)

<figcaption>OFT 논문에서 비교 대상으로 사용한 RDT-1B와 π₀의 ALOHA 시퀀스 예. 시작 동작이 어긋난 뒤 어떤 후속 행동이 나오는지 볼 수 있다. <a href="https://arxiv.org/html/2502.19645v2#S6.F6">Kim 외, 2025, 그림 6</a>. 원본을 축소해 WebP로 변환했다. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

| 관찰 | 확인할 기록 |
| --- | --- |
| 같은 색이 아닌 블록을 잡음 | 목표만 바꾼 지시 쌍, 대상 위치 교환, 영상의 가림과 조명 |
| 잡는 위치는 맞았지만 놓침 | 그리퍼 명령과 실제 벌어짐, 접근 방향, 접촉 시점의 손목 영상 |
| 물체를 떨어뜨린 뒤 계속 운반함 | 실패한 시점부터 재관측과 재계획, 작업 종료까지의 영상 |
| 청크가 넘어갈 때 멈추거나 흔들림 | 추론 시작 및 종료 시각, 실행한 청크 인덱스, 목표 자세와 추종 오차 |
| 카메라를 옮긴 뒤 성공률이 내려감 | 변경 전후의 영상 크롭, 내부 파라미터, 외부 보정과 로봇 기준 좌표 |

성공 여부는 시작 조건, 목표 상태, 시간 제한, 재시도와 사람 개입을 어떻게 셌는지와 함께 적는다. 열 번 중 여덟 번 성공했다면, 몇 개 장면과 물체를 사용했는지 및 나머지 두 번이 어느 단계에서 실패했는지도 기록한다. 동일한 시연에서 기록된 행동을 잘 맞추는 오프라인 손실과 모델이 낸 행동을 실제로 실행해 다음 관측까지 받는 폐루프 성공률은 측정 대상이 다르다. [LIBERO-Plus 논문][libero-plus] [OpenVLA-OFT 실기 평가][oft]

## 처음 검증할 때 확인할 순서

1. **체크포인트의 입출력을 확인한다.** 재현 코드와 함께 영상 순서와 해상도, 상태 항목, 학습에 사용한 행동 차원, 좌표계, 역정규화 통계와 청크 길이를 확인한다. OpenVLA는 데이터셋별 역정규화 키를 쓰고, LeRobot 정책은 저장된 전처리와 후처리 설정을 함께 불러온다. [OpenVLA 코드][openvla-code] [LeRobot의 SmolVLA 예제][smolvla-doc]
2. **녹화 영상에서 출력을 먼저 확인한다.** 정상적으로 접근하는 시연 한 건에서 모델의 첫 이동 방향, 그리퍼 명령, 청크의 형태와 계산 시간을 기록한다. 카메라 순서와 행동 부호의 오류는 이 단계에서 화면에 결과를 겹쳐 확인할 수 있다.
3. **시뮬레이션에서 폐루프를 실행한다.** 같은 명령에서 목표 물체의 위치나 색을 한 가지씩 바꾸고, 동일한 초기 상태 집합으로 바꾸기 전후를 평가한다. 환경과 로봇 프로필을 맞추는 방법은 [Isaac Sim과 Isaac Lab 글](/blog/isaac-sim-lab/)에서 이어서 볼 수 있다.
4. **실기에서는 제어기가 명령을 검사하도록 한다.** 모델 출력을 관절 또는 끝단 목표로 변환한 뒤 관절 범위, 이동 속도와 가속도, 작업 공간, 명령의 유효 시간을 확인한다. 상태나 이미지가 오래됐거나 명령 큐가 비면 제어기에서 설정한 절차대로 정지하도록 시험한다. 제어 루프를 통과한 동작이 시연과 같은 좌표계와 단위를 쓰는지도 확인한다. [NVIDIA Isaac GR00T 평가 및 배포 안내][groot-workflow]

로봇팔에 적용할 때는 손목 영상, 끝단 좌표, 그리퍼 개폐 규약을 먼저 맞춘다. 이동 로봇에서 언어로 목적지를 찾는 데 쓰려면, 중간 이동 목표를 어디까지 모델에 맡기고 지도, 위치 추정, 장애물 회피와 보행 제어가 어떤 관측을 사용하는지 정한다. 센서 사이의 변환과 영상 투영의 예는 [LiDAR–Visual SLAM 글](/blog/lidar-visual-slam/)에 정리돼 있다.

## 논문과 재현 자료

- **행동 토큰과 연속 행동**. [RT-2][rt2], [OpenVLA 모델과 코드][openvla-code], [OpenVLA-OFT 실기 영상과 평가 코드][oft-demo], [FAST 토크나이저][fast], [openpi 모델과 체크포인트][openpi-code].
- **시연 수집과 공개 데이터**. [Open X-Embodiment 프로젝트][oxe-project], [DROID 데이터와 수집 장비][droid-project], [LeRobotDataset 포맷][lerobot-dataset].
- **배포와 평가**. [RTC 추론 예시][rtc-demo], [LIBERO 코드와 데이터][libero-code], [Isaac GR00T 학습 및 평가 문서][groot17].
- **실제 동작 영상**. [π₀.₇][pi07], [NaVILA][navila-demo], [Gemini Robotics 2][gemini2], [Helix 2.5][helix25], [DreamZero][dreamzero-demo].

[rt1]: https://arxiv.org/abs/2212.06817
[rt2]: https://arxiv.org/abs/2307.15818
[openvla]: https://arxiv.org/html/2406.09246v3
[openvla-code]: https://github.com/openvla/openvla
[oft]: https://arxiv.org/html/2502.19645v2
[oft-demo]: https://openvla-oft.github.io/
[fast]: https://arxiv.org/html/2501.09747v1
[pi0]: https://arxiv.org/abs/2410.24164
[pi05]: https://arxiv.org/abs/2504.16054
[pi07]: https://www.pi.website/blog/pi07
[recap]: https://www.pi.website/blog/pistar06
[openpi-release]: https://www.pi.website/blog/openpi
[openpi-code]: https://github.com/Physical-Intelligence/openpi
[diffusion]: https://arxiv.org/abs/2303.04137
[octo]: https://arxiv.org/html/2405.12213v2
[rdt]: https://arxiv.org/abs/2410.07864
[smolvla]: https://arxiv.org/abs/2506.01844
[smolvla-doc]: https://huggingface.co/docs/lerobot/main/smolvla
[oxe]: https://arxiv.org/abs/2310.08864
[oxe-project]: https://robotics-transformer-x.github.io/
[droid]: https://arxiv.org/html/2403.12945v2
[droid-project]: https://droid-dataset.github.io/
[lerobot-dataset]: https://huggingface.co/blog/lerobot-datasets-v3
[groot-n1]: https://arxiv.org/html/2503.14734v2
[groot17]: https://github.com/NVIDIA/Isaac-GR00T
[groot-workflow]: https://developer.nvidia.com/blog/develop-humanoid-robot-policies-end-to-end-with-nvidia-isaac-gr00t/
[gemini2]: https://deepmind.google/blog/gemini-robotics-2-brings-whole-body-intelligence-to-robots/
[helix02]: https://www.figure.ai/news/helix-02
[helix25]: https://www.figure.ai/news/helix-2-5-zero-shot-30-home-generalization
[navila]: https://arxiv.org/html/2412.04453v2
[navila-demo]: https://navila-bot.github.io/
[dreamzero]: https://arxiv.org/html/2602.15922v1
[dreamzero-demo]: https://dreamzero0.github.io/
[rtc]: https://arxiv.org/abs/2506.07339
[rtc-demo]: https://www.pi.website/research/real_time_chunking
[libero]: https://arxiv.org/abs/2306.03310
[libero-plus]: https://openaccess.thecvf.com/content/CVPR2026/html/Fei_LIBERO-Plus_A_Progressive_Robustness_Benchmark_for_Visual-Language-Action_Models_CVPR_2026_paper.html
[libero-code]: https://github.com/Lifelong-Robot-Learning/LIBERO
