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
summary: "영상과 언어를 로봇 행동으로 바꾸는 구조. 행동 토큰과 연속 궤적, 모델별 차이, 시뮬레이션과 로봇 실험."
---

VLA(Vision-Language-Action)는 카메라 영상과 작업 지시로 로봇의 다음 행동을 계산한다. “파란 블록을 트레이에 넣어”라는 지시를 받으면 현재 장면에 맞는 그리퍼 이동량과 개폐 명령을 낸다. [RT-2 논문][rt2]

<figure class="post-figure">

![OpenVLA-OFT+ 구조와 ALOHA 양팔 로봇이 천을 접고 도구와 물체를 다루는 사진](./oft-aloha.webp)

<figcaption>OpenVLA-OFT+의 ALOHA 실험. 외부 카메라 한 대와 손목 카메라 두 대를 사용했다. <a href="https://arxiv.org/html/2502.19645v2#S0.F1">Kim 외, 그림 1</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

[행동 생성](#행동을-만드는-방식), [대표 모델 비교](#대표-모델-비교), [평가 결과](#평가-결과-읽기)

## 모델의 입력과 출력

외부 카메라에는 블록과 트레이의 배치가 보인다. 손목 카메라는 그리퍼가 물체에 닿기 직전의 장면을 보여준다. 모델에 따라 현재 관절 각도와 그리퍼 상태도 입력에 넣는다. OpenVLA는 DINOv2와 SigLIP으로 영상 특징을 뽑고, 그 특징을 언어 지시와 함께 처리한다. [OpenVLA 논문 §3][openvla]

출력이 7차원 끝단 명령이라면 이동 3개, 회전 3개, 그리퍼 명령 1개로 구성된다. <code>Δx = 0.02 m</code>의 이동 방향은 x축을 로봇 베이스에 잡았는지, 그리퍼에 잡았는지에 따라 달라진다. 실행 전 좌표계, 회전 표기, 단위와 그리퍼 부호를 확인한다. 정규화된 행동값은 학습 데이터의 통계로 복원한다. [OpenVLA 추론 코드][openvla-code]

<figure class="post-figure">

![OpenVLA에서 영상과 언어를 Llama 2에 입력하고 행동 토큰을 이동, 회전, 그리퍼 값으로 복원하는 구조](./openvla-architecture.webp)

<figcaption>OpenVLA의 입력과 7차원 행동 출력. <a href="https://arxiv.org/html/2406.09246v3#S3.F2">Kim 외, 그림 2</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

## 행동을 만드는 방식

### 이산 행동 토큰

RT-2는 로봇 제어값을 토큰으로 바꿔 VLM이 순서대로 출력하도록 학습했다. OpenVLA도 행동 성분을 따로 양자화한다. 각 성분의 학습값에서 1백분위수부터 99백분위수까지를 256구간으로 나눈다. 이동 범위가 -4 cm부터 +4 cm라면 구간 폭은 약 0.31 mm다. 실제 동작에는 예측, 센서 보정, 제어 과정의 오차가 함께 반영된다. [RT-2 논문][rt2] [OpenVLA 논문 §3.2][openvla]

FAST는 여러 시점의 행동을 묶어 압축한다. 각 성분의 시간열에 DCT를 적용하고 계수를 양자화한 뒤 BPE로 토큰화한다. π₀-FAST가 이 토큰을 생성하면 디코더가 연속 행동을 복원한다. [FAST 논문 §4][fast] [openpi 공개 안내][openpi-release]

<figure class="post-figure">

![FAST 연구에서 양팔 로봇이 천을 접거나 물체를 집는 장면과 시뮬레이션 과제](./fast-robot-tasks.webp)

<figcaption>FAST의 로봇 실험과 시뮬레이션 과제. <a href="https://arxiv.org/html/2501.09747v1#S6.F5">Pertsch 외, 그림 5</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

### 연속 행동을 직접 예측하는 방법

- **회귀**. OpenVLA-OFT는 여러 시점의 행동을 병렬로 디코딩하고 L1 손실로 학습한 헤드에서 실수값을 출력한다. [OpenVLA-OFT 논문 §III–IV][oft]
- **Diffusion**. Octo와 RDT-1B는 영상과 지시를 조건으로 잡음에서 시작해 행동 시퀀스를 복원한다. 같은 물체를 여러 방향에서 잡을 수 있는 상황처럼 정답 궤적이 여럿인 경우를 표현할 수 있다. [Diffusion Policy 논문][diffusion] [Octo 논문][octo] [RDT-1B 논문][rdt]
- **Flow Matching**. π₀의 행동 헤드는 잡음 <code>ε</code>에서 시연 행동 <code>A</code>로 향하는 방향을 학습한다. 직선 경로 <code>Aₛ = (1−s)ε + sA</code>에서 목표 방향은 <code>A−ε</code>다. 추론할 때는 관측과 지시로 얻은 벡터장을 수치 적분해 청크를 만든다. [π₀ 논문 §4][pi0]

### 행동 청크와 실행 주기

행동 청크(action chunk)는 앞으로 실행할 여러 명령의 묶음이다. 20 Hz에서 10개를 생성하면 0.5초 분량이다. 그중 앞의 4개를 실행하고 새 관측으로 다시 추론하면 0.2초마다 계획을 갱신한다. [OpenVLA-OFT 논문 §III][oft]

<figure class="post-figure post-figure--diagram">

![50밀리초씩 네 행동을 실행하는 동안 다음 청크를 추론하고 200밀리초에 새 청크로 바꾸는 예시](./action-chunk-timing.webp)

<figcaption>20 Hz 제어 예시. 50 ms에 시작한 추론이 170 ms에 끝나고, 200 ms에 새 청크를 사용한다.</figcaption>
</figure>

실행과 추론을 겹치면 청크 사이의 대기를 줄일 수 있다. 이미 실행하기로 한 부분과 새 출력이 어긋나면 경계에서 동작이 튄다. RTC는 새 청크를 계산할 때 이전 청크의 실행 예정 구간을 반영한다. 지연을 잴 때는 이미지 취득부터 명령 전달까지 포함한다. [Real-Time Chunking 논문][rtc] [실행 예시][rtc-demo]

## 시연 데이터와 학습

시연 한 회에는 작업 지시, 카메라 영상, 로봇 상태, 조종 명령이 들어간다. 영상과 명령을 같은 시각에 맞춰야 그리퍼가 닫히기 직전의 화면을 올바른 행동과 연결할 수 있다. LeRobotDataset v3.0은 영상과 수치 데이터를 따로 저장하고 타임스탬프로 맞춘다. [LeRobotDataset v3.0][lerobot-dataset]

<figure class="post-figure">

![DROID에서 Franka Panda 로봇팔에 손목과 외부 스테레오 카메라, 원격 조작 장비를 연결한 사진](./droid-platform.webp)

<figcaption>DROID 수집 장비. Franka 로봇팔에 손목 카메라와 위치를 바꿀 수 있는 외부 카메라를 달았다. <a href="https://arxiv.org/html/2403.12945v2#S3.F0">Khazatsky 외, 그림 0</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

| 데이터 | 구성 |
| --- | --- |
| [Open X-Embodiment][oxe] | 22종의 로봇을 사용한 조작 시연. 데이터셋마다 카메라, 제어 주기와 행동 형식이 다르다. |
| [DROID][droid] | 같은 Franka 장비로 564개 장면에서 모은 약 7만 6천 시연. 총 기록 시간은 약 350시간이다. |

<figure class="post-figure">

![주방, 사무실, 실험실과 주거 공간에서 로봇팔 조작을 기록한 DROID 장면 모음](./droid-scenes.webp)

<figcaption>DROID의 작업 장소. 같은 장비를 주방과 사무실 등 서로 다른 환경에 배치했다. <a href="https://arxiv.org/html/2403.12945v2#A2.F10">Khazatsky 외, 그림 10</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

### 사전학습과 로봇별 적응

행동 복제(Behavior Cloning)는 관측과 지시가 주어졌을 때 시연의 행동을 예측하도록 학습한다. OpenVLA는 약 97만 시연, Octo는 약 80만 시연을 사전학습에 썼다. 새 로봇에 적용할 때는 카메라와 행동 형식을 맞추고 해당 장비의 시연으로 미세조정한다. OpenVLA와 OFT는 이 과정에 LoRA를 사용했다. [OpenVLA 논문][openvla] [Octo 논문][octo] [OFT 학습 코드][oft-demo]

성공 시연에만 맞춘 정책은 물체를 떨어뜨린 뒤의 동작을 배우기 어렵다. π*₀.₆의 RECAP은 로봇의 자체 실행과 사람의 교정 기록까지 모아 정책을 개선한다. GR00T N1은 로봇 시연과 사람 영상, 합성 데이터를 함께 학습에 썼다. [RECAP][recap] [GR00T N1 학습 데이터][groot-n1]

## 대표 모델 비교

### 조작 정책과 행동 생성 방식

| 모델 | 행동 출력 | 특징 |
| --- | --- | --- |
| [RT-1][rt1] | 이산 제어값 | 실제 로봇 시연으로 학습한 초기 Robotics Transformer |
| [RT-2][rt2] | 자동회귀 행동 토큰 | 웹 영상 및 언어 과제와 로봇 시연을 함께 학습 |
| [OpenVLA][openvla] | 7차원 행동을 토큰으로 출력 | 공개 7B 체크포인트와 데이터셋별 역정규화 |
| [OpenVLA-OFT][oft] | 병렬 디코딩과 연속 회귀 | 행동 청크의 처리량과 ALOHA 양팔 평가 |
| [Octo][octo] | Diffusion | 언어 또는 목표 이미지 조건, 여러 로봇에서의 적응 |
| [RDT-1B][rdt] | Diffusion Transformer | 양팔 조작과 손 사이의 협응 |
| [π₀][pi0] / [π₀-FAST][fast] | Flow Matching / 압축 행동 토큰 | 같은 계열의 연속 생성과 토큰 생성 |
| [SmolVLA][smolvla] | Flow Matching | 약 4억 5천만 파라미터, LeRobot에서 비동기 실행 지원 |

<figure class="post-figure">

![WidowX, UR5, RT-1 등 서로 다른 로봇에서 Octo를 평가한 장비와 작업대 사진](./octo-robot-platforms.webp)

<figcaption>Octo의 제로샷 평가와 미세조정 후 평가에 쓰인 로봇. <a href="https://arxiv.org/html/2405.12213v2#S3.F3">Octo Model Team, 그림 3</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

### 장기 작업, 전신 제어, 이동

| 모델 | 적용 범위 | 특징 |
| --- | --- | --- |
| [π₀.₅][pi05] / [π₀.₇][pi07] | 여러 단계의 조작 | π₀.₅의 서브태스크와 연속 제어, π₀.₇의 언어와 목표 이미지 조건 |
| [Isaac GR00T N1.7][groot17] | 휴머노이드와 여러 로봇 형태 | Cosmos-Reason2-2B와 Flow Matching 행동 헤드 |
| [Gemini Robotics 2][gemini2] | 로봇 행동과 물리적 추론 | 행동을 출력하는 VLA, Robotics-ER 2, 기기 내 실행용 모델 |
| [Helix 02][helix02] / [Helix 2.5][helix25] | 전신 이동과 양손 조작 | Helix 02의 전신 제어, Helix 2.5의 새로운 가정 환경 평가 |
| [NaVILA][navila] | 사족보행 로봇 내비게이션 | 영상과 지시로 중간 이동 명령을 만들고 보행 정책에 전달 |
| [DreamZero][dreamzero] | World Action Model | 미래 영상과 로봇 행동을 함께 생성 |

<figure class="post-figure">

![Fourier GR-1 휴머노이드가 양손으로 그릇과 물체를 조작한 초기 GR00T N1 실험 사진](./groot-real-robots.webp)

<figcaption>초기 GR00T N1을 Fourier GR-1에서 시험한 장면. <a href="https://arxiv.org/html/2503.14734v2#S4.F8">Bjorck 외, 그림 8</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

NaVILA는 “75 cm 앞으로” 같은 중간 명령을 만들고 다리 제어는 시각 기반 보행 정책에 맡긴다. 연구팀은 시뮬레이션에서 도착률과 경로를 평가하고 Go2가 실제 환경을 주행하는 모습도 공개했다. [NaVILA 논문][navila] [Go2 주행 영상][navila-demo]

<figure class="post-figure">

![NaVILA에서 보행 로봇이 지시를 따라 복도와 야외 계단, 보도를 이동하는 사진](./navila-go2.webp)

<figcaption>NaVILA의 실내외 주행. 사진 아래에 로봇에 보낸 지시가 함께 표시돼 있다. <a href="https://arxiv.org/html/2412.04453v2#S3.F7">Cheng 외, 그림 7</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

DreamZero는 카메라에 다음으로 보일 장면과 로봇의 행동을 함께 예측한다. 생성 영상의 움직임과 실제 로봇의 작업 성공 여부를 각각 확인한다. [DreamZero 논문][dreamzero]

<figure class="post-figure">

![DreamZero의 실제 실행 영상과 모델이 행동과 함께 생성한 미래 영상을 위아래로 비교한 장면](./dreamzero-video-action.webp)

<figcaption>위쪽은 실제 로봇을 촬영한 영상이고, 아래쪽은 DreamZero가 생성한 영상이다. <a href="https://arxiv.org/html/2602.15922v1#S1.F2">Ye 외, 그림 2</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

## 평가 결과 읽기

LIBERO는 배치(Spatial), 물체(Object), 목표(Goal), 장기 작업(Long)을 바꿔 조작 정책을 평가한다. LIBERO-Plus는 여기에 카메라 시점, 조명, 지시 표현 등의 변화를 더한다. [LIBERO 논문][libero] [LIBERO-Plus 논문][libero-plus]

<figure class="post-figure">

![LIBERO의 Spatial, Object, Goal, Long 로봇팔 시뮬레이션 과제 예시](./libero-suites.webp)

<figcaption>LIBERO의 네 과제 묶음. 각 묶음에서 두 과제를 제시했다. <a href="https://arxiv.org/html/2502.19645v2#S5.F3">Kim 외, 그림 3</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

### OpenVLA-OFT 결과의 조건

| 구성 | LIBERO 평균 성공률 |
| --- | ---: |
| 기존 OpenVLA | 76.5% |
| 병렬 디코딩과 행동 청크 | 90.2% |
| OFT 연속 L1 회귀 | 95.3% |
| OFT 추가 입력 구성 | 97.1% |

위 세 구성은 외부 영상과 작업 지시를 썼다. 97.1% 구성은 손목 영상을 추가했고 로봇 상태를 선택 입력으로 받는다. 네 수치 모두 실패 시연을 걸러낸 데이터로 학습한 뒤 LIBERO 네 묶음에서 평가한 평균이다. [OpenVLA-OFT 논문 표 I][oft]

A100 추론 실험에서 기본 모델은 약 240 ms에 행동 1개, 외부 영상 한 장을 쓴 연속 L1 구성은 약 73 ms에 행동 8개를 생성했다. 생성 처리량은 초당 4.2개에서 109.7개로 늘었다. 로봇을 움직일 때는 제어 주기와 관측부터 명령 실행까지 걸린 시간을 함께 잰다. [OpenVLA-OFT 논문 표 II][oft]

### 로봇 실험의 실패 사례

<figure class="post-figure">

![RDT-1B와 π₀의 ALOHA 실험에서 놓친 그릇과 흘린 재료에 대한 후속 행동을 비교한 시퀀스](./oft-recovery-rollouts.webp)

<figcaption>RDT-1B와 π₀에서 조작이 어긋난 뒤의 행동 예시. <a href="https://arxiv.org/html/2502.19645v2#S6.F6">Kim 외, 그림 6</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

| 실패 | 확인할 기록 |
| --- | --- |
| 다른 물체를 집음 | 목표만 바꾼 지시 쌍, 물체 위치, 카메라 가림 |
| 집는 도중 놓침 | 손목 영상, 접근 자세, 그리퍼 명령과 실제 개폐 |
| 물체를 떨어뜨린 채 다음 동작으로 넘어감 | 실패 직후 재관측, 재시도 및 종료 판단 |
| 청크 경계에서 멈추거나 흔들림 | 추론 시각, 실행한 명령 번호, 제어기 추종 오차 |

성공 횟수는 전체 시도 횟수, 제한 시간, 초기 배치, 사람 개입 여부와 함께 남긴다. 시연의 행동값을 맞추는 오프라인 평가와 로봇이 움직여 새 관측을 받는 폐루프 평가를 각각 기록한다. [LIBERO-Plus 논문][libero-plus] [OpenVLA-OFT 로봇 실험][oft]

## 처음 검증할 때 확인할 순서

1. **입출력을 맞춘다.** 카메라 순서, 상태 필드, 행동 차원, 좌표계, 단위와 역정규화 통계를 확인한다. [OpenVLA 코드][openvla-code] [LeRobot SmolVLA 문서][smolvla-doc]
2. **녹화한 시연을 넣는다.** 첫 이동 방향, 그리퍼 부호, 청크 길이와 추론 시간을 본다.
3. **시뮬레이션에서 실행한다.** 초기 상태를 고정하고 물체 위치나 색을 한 가지씩 바꿔 성공률을 비교한다. [Isaac Sim과 Isaac Lab](/blog/isaac-sim-lab/)
4. **제어기에서 명령을 검사한다.** 작업 공간, 관절과 속도 범위, 명령의 유효 시간을 확인하고 카메라나 명령 입력이 끊겼을 때의 정지를 시험한다. [Isaac GR00T 배포 문서][groot-workflow]

이동 로봇에서는 언어로 받은 목표와 센서로 추정한 위치를 같은 기준에 놓는 과정이 필요하다. LiDAR 점군을 카메라 영상에 투영하는 예는 [LiDAR–Visual SLAM](/blog/lidar-visual-slam/)에 있다.

## 논문과 재현 자료

- [OpenVLA 코드][openvla-code], [OFT 실험과 코드][oft-demo], [openpi 체크포인트][openpi-code]
- [Open X-Embodiment][oxe-project], [DROID 수집 자료][droid-project], [LeRobotDataset][lerobot-dataset]
- [RTC 실행 예제][rtc-demo], [LIBERO 코드와 데이터][libero-code], [Isaac GR00T][groot17]
- 로봇 동작 영상 [π₀.₇][pi07], [NaVILA][navila-demo], [Gemini Robotics 2][gemini2], [Helix 2.5][helix25], [DreamZero][dreamzero-demo]

논문 그림은 WebP로 변환했다. 큰 그림은 가로 1,600 px로 줄였다.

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
