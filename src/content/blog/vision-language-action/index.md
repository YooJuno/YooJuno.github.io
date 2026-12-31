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
summary: "OpenVLA의 7차원 행동 표현과 Action Chunking. WidowX 실험의 과제별 성공률, LIBERO 평가와 추론 지연."
updated: "2026-12-31"
---

**VLA(Vision-Language-Action)**는 카메라 영상과 자연어 지시를 입력받아 로봇의 동작을 예측한다. OpenVLA는 한 번의 추론으로 로봇팔의 이동량과 회전량, 그리퍼 명령을 출력한다.

<div id="사진-한-장에서-손끝-명령까지" class="post-heading-anchor" aria-hidden="true"></div>

## OpenVLA

[OpenVLA][openvla]는 DINOv2와 SigLIP에서 추출한 영상 특징을 언어 모델의 입력 차원에 맞춰 투영한다. Llama 2는 이 특징과 작업 지시를 받아 행동 토큰 7개를 생성한다.

<figure class="post-figure">

![OpenVLA에서 영상과 언어를 Llama 2에 입력하고 행동 토큰을 이동, 회전, 그리퍼 값으로 복원하는 구조](./openvla-architecture.webp)

<figcaption>OpenVLA의 입력과 7차원 행동 출력. <a href="https://arxiv.org/html/2406.09246v3#S3.F2">Kim 외, 그림 2</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

출력은 end effector의 위치 변화 3축, 회전 변화 3축, 그리퍼 개폐 1축으로 구성된다.

<figure class="post-figure">

![DROID에서 Franka Panda 로봇팔에 손목과 외부 스테레오 카메라, 원격 조작 장비를 연결한 사진](./droid-platform.webp)

<figcaption>DROID 수집 장비. Franka 로봇팔에 손목 카메라와 위치를 바꿀 수 있는 외부 카메라를 달았다. <a href="https://arxiv.org/html/2403.12945v2#S3.F0">Khazatsky 외, 그림 0</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

[DROID][droid]의 데이터 수집 장비는 외부 카메라와 손목 카메라를 함께 사용한다. 외부 카메라는 작업 공간을, 손목 카메라는 그리퍼와 물체의 접촉 부위를 촬영한다.

<figure class="post-figure">

![싱크대에서 컵 옮기기, 가지 담기 등 WidowX의 일곱 가지 조작 과제](./bridge-tasks.jpg)

<figcaption>BridgeData V2의 시연 영상. 같은 싱크대에서 지시에 따라 집을 물체와 도착 위치가 달라진다. 왼쪽 아래는 가지를 냄비에 넣는 과제다. <a href="https://arxiv.org/pdf/2406.09246#page=25">Kim 외, 2024, 그림 8</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

<div id="로봇이-2-cm를-표현하는-방법" class="post-heading-anchor" aria-hidden="true"></div>

## Action Token

[RT-2][rt2]와 OpenVLA는 동작의 각 성분을 이산 토큰으로 표현한다.

OpenVLA는 학습 데이터에서 각 성분의 1백분위수와 99백분위수 사이를 256개 구간으로 나눈다. 예를 들어 X축 이동 범위가 −4 cm에서 +4 cm라면 토큰 한 칸의 폭은 0.3125 mm다. 실제 위치 오차에는 물체 위치 추정 오차와 로봇의 제어 오차도 포함된다. [OpenVLA의 행동 표현][openvla]

[OpenVLA 추론 코드][openvla-code]는 데이터셋별 통계로 명령의 물리 단위를 복원한다. 같은 X축 이동 명령도 기준 좌표계가 로봇 베이스인지 손목인지에 따라 실제 이동 방향이 달라진다.

<div id="피망을-놓친-다음-02초" class="post-heading-anchor" aria-hidden="true"></div>

## Action Chunking

제어 주파수가 20 Hz이면 50 ms마다 새 명령이 필요하다. 추론 시간이 120 ms인 경우 한 주기 안에 다음 명령을 생성할 수 없다.

**Action Chunking**은 한 번의 추론으로 여러 시점의 명령을 생성한다. 20 Hz에서 명령 10개는 0.5초 분량이다. 이 중 몇 개를 실행할지가 새 관측을 반영하는 시점을 결정한다.

<figure class="post-figure post-figure--diagram">

![50밀리초씩 네 행동을 실행하는 동안 다음 청크를 추론하고 200밀리초에 새 청크로 바꾸는 예시](./action-chunk-timing.webp)

<figcaption>20 Hz 제어 예시. 50 ms에 시작한 추론이 170 ms에 끝나고, 200 ms에 새 청크를 사용한다.</figcaption>
</figure>

위 예시에서 50 ms에 촬영한 영상의 추론 결과는 170 ms에 도착한다. 다음 제어 시각인 200 ms에 새 명령을 적용하면 촬영 시점과 150 ms 차이가 난다. [Real-Time Chunking][rtc]은 이 사이에 실행할 명령을 조건으로 주고 나머지 동작을 예측해 두 궤적을 연결한다. [실행 영상][rtc-demo]

| 방법 | 여러 시점의 명령을 만드는 과정 |
| --- | --- |
| [OpenVLA-OFT][oft] | 여러 시점의 이동량과 회전량을 실수로 한꺼번에 예측한다. 예측과 시연의 절댓값 차이로 학습한다. |
| [FAST][fast] | 시간에 따른 움직임을 주파수 성분으로 바꾸고 압축해 토큰으로 표현한다. 실행할 때 토큰에서 연속된 움직임을 복원한다. |
| [Diffusion Policy][diffusion]와 [RDT-1B][rdt] | 무작위 잡음에서 시작해 관측에 맞는 동작이 남도록 여러 단계에 걸쳐 잡음을 걷어 낸다. |
| [π₀][pi0] | 잡음에서 시연 동작으로 가는 방향을 학습한다. 추론 중에 그 방향을 여러 번 따라가며 동작을 만든다. 이 방식을 플로 매칭이라고 한다. |

<div id="한-번-놓친-뒤의-행동" class="post-heading-anchor" aria-hidden="true"></div>

## 실패 후 재시도

[OpenVLA-OFT 논문의 ALOHA 실험][oft]에서 위쪽 로봇은 왼팔로 그릇을 옮기는 데 실패한 뒤에도 오른팔로 원래 목표 위치에 재료를 붓는다. 아래쪽 로봇은 오른팔로 피망을 놓친 뒤 그리퍼의 위치를 조정해 다시 집는다.

<figure class="post-figure">

![RDT-1B와 π₀의 ALOHA 실험에서 놓친 그릇과 흘린 재료에 대한 후속 행동을 비교한 시퀀스](./oft-recovery-rollouts.webp)

<figcaption>RDT-1B와 π₀에서 조작이 어긋난 뒤의 행동 예시. <a href="https://arxiv.org/html/2502.19645v2#S6.F6">Kim 외, 그림 6</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

실패 후 반응 시간을 측정하려면 그리퍼가 비어 있는 첫 영상의 촬영 시각, 이 영상을 사용한 추론의 완료 시각, 재시도 명령의 실행 시각을 구분해 기록한다.

<div id="성공률과-속도를-따로-읽기" class="post-heading-anchor" aria-hidden="true"></div>

## 성공률과 추론 시간

<figure class="post-figure">

![BridgeData V2에서 WidowX 로봇의 과제 유형별 성공률](./widowx.png)

<figcaption>OpenVLA(빨강)는 평균 70.6%, RT-2-X(초록)는 50.6%였다. 학습에 없던 물체와 개념을 다루는 Semantic Generalization 항목에서는 각각 36.1%, 38.8%였다. <a href="https://arxiv.org/pdf/2406.09246#page=7">Kim 외, 2024, 그림 3</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

다음 표는 [OpenVLA-OFT][oft]에서 측정한 [LIBERO 시뮬레이션][libero] 결과다.

| 구성 | LIBERO 평균 성공률 |
| --- | ---: |
| 기존 OpenVLA | 76.5% |
| 병렬 디코딩과 행동 청크 | 90.2% |
| OFT 연속 L1 회귀 | 95.3% |
| OFT 추가 입력 구성 | 97.1% |

처음 세 구성은 외부 카메라와 작업 지시를 사용했다. 마지막 구성은 손목 영상까지 추가했으므로 95.3%와 97.1%의 차이에는 입력 변경의 효과가 포함된다. [논문 표 I][oft]

A100에서 기존 OpenVLA는 약 240 ms에 명령 1개, 외부 영상 한 장을 쓰는 OFT 연속 회귀 모델은 약 73 ms에 명령 8개를 생성했다. OFT의 초당 명령 수는 약 110개지만, 새 영상으로 추론하는 빈도는 순차 실행 기준 약 14 Hz다. [논문 표 II][oft]

## 코드와 데이터

- [OpenVLA 추론 코드][openvla-code]와 [OpenVLA-OFT 실험][oft-demo]
- [DROID 시연 데이터][droid-project]와 [Open X-Embodiment][oxe-project]
- [LIBERO 실행 코드][libero-code]와 [openpi 체크포인트][openpi-code]

논문 그림은 WebP로 변환했고 큰 그림은 가로 1,600 px로 줄였다.

[rt2]: https://arxiv.org/abs/2307.15818
[openvla]: https://arxiv.org/html/2406.09246v3
[openvla-code]: https://github.com/openvla/openvla
[oft]: https://arxiv.org/html/2502.19645v2
[oft-demo]: https://openvla-oft.github.io/
[fast]: https://arxiv.org/html/2501.09747v1
[pi0]: https://arxiv.org/abs/2410.24164
[openpi-code]: https://github.com/Physical-Intelligence/openpi
[diffusion]: https://arxiv.org/abs/2303.04137
[rdt]: https://arxiv.org/abs/2410.07864
[oxe-project]: https://robotics-transformer-x.github.io/
[droid]: https://arxiv.org/html/2403.12945v2
[droid-project]: https://droid-dataset.github.io/
[rtc]: https://arxiv.org/abs/2506.07339
[rtc-demo]: https://www.pi.website/research/real_time_chunking
[libero]: https://arxiv.org/abs/2306.03310
[libero-code]: https://github.com/Lifelong-Robot-Learning/LIBERO
