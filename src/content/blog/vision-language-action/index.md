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
summary: "초록 피망을 헛짚은 로봇이 다시 집기까지, 카메라 영상이 손끝 명령으로 바뀌는 과정과 추론 지연을 따라간다."
updated: "2026-12-20"
---

로봇팔에 “초록색 피망을 냄비에 넣어”라고 시켜 보자. 테이블 위에는 빨간 피망과 옥수수도 있다. 초록색 피망을 골랐더라도, 손을 뻗는 사이에 피망이 굴러갔다면 로봇은 어디를 집어야 할까?

VLA(Vision-Language-Action)는 카메라로 본 장면과 말로 받은 지시를 바탕으로 로봇의 다음 동작을 내놓는 모델이다. 피망을 놓친 순간에도 지시는 그대로다. 바뀐 건 카메라에 보이는 손과 피망의 위치다. 이 차이가 다음 동작에 얼마나 빨리 반영되는지가 실제 로봇에서는 중요하다.

## 사진 한 장에서 손끝 명령까지

[OpenVLA 논문][openvla]의 예시는 가지를 그릇에 담는 작업이다. 아래 그림의 왼쪽에서 사진과 문장을 따로 읽은 뒤, 가운데 언어 모델이 두 정보를 함께 처리한다. 오른쪽 끝에 나오는 숫자 일곱 개가 로봇팔에 보낼 한 번의 명령이다.

<figure class="post-figure">

![OpenVLA에서 영상과 언어를 Llama 2에 입력하고 행동 토큰을 이동, 회전, 그리퍼 값으로 복원하는 구조](./openvla-architecture.webp)

<figcaption>OpenVLA의 입력과 7차원 행동 출력. <a href="https://arxiv.org/html/2406.09246v3#S3.F2">Kim 외, 그림 2</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

일곱 숫자 중 세 개는 손끝을 얼마나 옮길지, 세 개는 어느 방향으로 얼마나 돌릴지 나타낸다. 마지막 하나는 물체를 잡는 두 손가락, 즉 그리퍼를 열고 닫는 데 쓴다. 이런 명령을 내려면 사람의 시연에서도 사진과 지시, 당시 로봇 상태와 조종 명령을 시간 순서에 맞게 기록해 둬야 한다.

<figure class="post-figure">

![DROID에서 Franka Panda 로봇팔에 손목과 외부 스테레오 카메라, 원격 조작 장비를 연결한 사진](./droid-platform.webp)

<figcaption>DROID 수집 장비. Franka 로봇팔에 손목 카메라와 위치를 바꿀 수 있는 외부 카메라를 달았다. <a href="https://arxiv.org/html/2403.12945v2#S3.F0">Khazatsky 외, 그림 0</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

테이블 전체가 나오는 카메라로는 냄비와 피망을 한눈에 볼 수 있다. 반면 손이 피망 바로 위까지 내려오면 팔에 가려 둘 사이가 잘 보이지 않는다. [DROID][droid]의 수집 장비처럼 손목에도 카메라를 달면 이때 손가락 사이에 뭐가 있는지 가까이서 볼 수 있다.

## 로봇이 2 cm를 표현하는 방법

손끝을 x축 방향으로 2 cm 움직이는 명령 하나만 떼어 보자. 언어 모델은 보통 단어 조각을 하나씩 고른다. [RT-2][rt2]와 OpenVLA는 움직임도 고를 수 있는 항목으로 바꿨다.

OpenVLA는 학습 데이터에서 각 명령 성분의 1백분위수와 99백분위수 사이를 256칸으로 나눈다. 예를 들어 x축 이동 범위가 −4 cm에서 +4 cm라면 한 칸은 약 0.31 mm다. 모델은 +2 cm가 들어 있는 칸을 뜻하는 토큰을 고른다. 이 0.31 mm는 숫자를 표현하는 간격이다. 실물 피망의 위치를 그만큼 정밀하게 안다는 뜻은 아니다. [OpenVLA의 행동 표현][openvla]

여기서 로봇을 바꾼다면 같은 +2 cm 명령부터 확인해야 한다. x축이 로봇 받침대에 고정된 경우와 손목을 따라 회전하는 경우는 움직이는 방향이 다르다. [공개 추론 코드][openvla-code]에서 어느 로봇의 통계로 정규화된 값을 되돌리는지도 함께 살펴볼 부분이다.

## 피망을 놓친 다음 0.2초

한 번 움직일 때마다 모델의 답을 기다리면 어떻게 될까. 초당 20번 명령을 받는 제어기는 50 ms 뒤에 다음 명령이 필요하다. 추론에 120 ms가 걸린다고 가정하면 한 주기 안에 새 명령을 준비하기 어렵다.

그래서 여러 시점의 명령을 한 번에 예측해 둔다. 이 묶음을 **행동 청크**라고 한다. 명령 열 개를 받으면 0.5초 동안 움직일 수 있다. 그런데 첫 동작에서 이미 피망을 놓쳤다면 나머지 아홉 개는 어떻게 해야 할까.

<figure class="post-figure post-figure--diagram">

![50밀리초씩 네 행동을 실행하는 동안 다음 청크를 추론하고 200밀리초에 새 청크로 바꾸는 예시](./action-chunk-timing.webp)

<figcaption>20 Hz 제어 예시. 50 ms에 시작한 추론이 170 ms에 끝나고, 200 ms에 새 청크를 사용한다.</figcaption>
</figure>

그림에서는 준비해 둔 명령 중 앞의 네 개만 실행한다. 50 ms에 두 번째 명령을 보내면서 새 장면으로 추론을 시작하면 170 ms에 결과가 나온다. 200 ms에는 새 결과로 바꿀 수 있다. 단, 새 장면을 찍은 뒤에도 손은 150 ms 동안 움직였다. 새로 계산한 첫 자세가 그 손의 위치와 다르면 교체하는 순간 팔이 튄다. [Real-Time Chunking][rtc]은 다음 명령 묶음을 만들 때 이미 실행이 정해진 동작을 조건으로 넣어 이 경계를 맞춘다. [실행 영상][rtc-demo]

같은 명령 묶음도 모델마다 만드는 방법이 다르다.

| 방법 | 여러 시점의 명령을 만드는 과정 |
| --- | --- |
| [OpenVLA-OFT][oft] | 여러 시점의 이동량과 회전량을 실수로 한꺼번에 예측한다. 예측과 시연의 절댓값 차이로 학습한다. |
| [FAST][fast] | 시간에 따른 움직임을 주파수 성분으로 바꾸고 압축해 토큰으로 표현한다. 실행할 때 토큰에서 연속된 움직임을 복원한다. |
| [Diffusion Policy][diffusion]와 [RDT-1B][rdt] | 무작위 잡음에서 시작해 관측에 맞는 동작이 남도록 여러 단계에 걸쳐 잡음을 걷어 낸다. |
| [π₀][pi0] | 잡음에서 시연 동작으로 가는 방향을 학습한다. 추론 중에 그 방향을 여러 번 따라가며 동작을 만든다. 이 방식을 플로 매칭이라고 한다. |

## 한 번 놓친 뒤의 행동

[OpenVLA-OFT 연구진의 양팔 로봇 실험][oft]에서 두 장면을 골라 보자. 위쪽에서는 왼팔이 초록색 그릇을 테이블 가운데로 옮기는 데 실패한다. 오른팔은 예정대로 재료를 떠서 그릇이 있어야 할 자리에 쏟는다. 아래쪽에서는 오른팔이 초록 피망을 한 번 헛짚고, 다시 다가가 집는다.

<figure class="post-figure">

![RDT-1B와 π₀의 ALOHA 실험에서 놓친 그릇과 흘린 재료에 대한 후속 행동을 비교한 시퀀스](./oft-recovery-rollouts.webp)

<figcaption>RDT-1B와 π₀에서 조작이 어긋난 뒤의 행동 예시. <a href="https://arxiv.org/html/2502.19645v2#S6.F6">Kim 외, 그림 6</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

두 장면은 과제도 모델도 다르다. 이 사진에서 확인할 수 있는 건 실패 직후의 동작이다. 피망을 놓쳤는데도 손이 냄비로 향했다면, 먼저 손목 영상에서 빈 그리퍼가 보인 시각을 찾는다. 다음으로 그 영상을 입력으로 쓴 추론 결과가 언제 제어기에 도착했는지 본다. 아직 이전 명령을 실행 중이었는지, 실패를 본 뒤에도 같은 동작을 골랐는지 구분할 수 있다.

## 성공률과 속도를 따로 읽기

같은 논문의 [LIBERO 시뮬레이션][libero] 결과를 보면 명령을 만드는 방식을 바꿀 때와 입력을 늘릴 때의 차이가 보인다.

| 구성 | LIBERO 평균 성공률 |
| --- | ---: |
| 기존 OpenVLA | 76.5% |
| 병렬 디코딩과 행동 청크 | 90.2% |
| OFT 연속 L1 회귀 | 95.3% |
| OFT 추가 입력 구성 | 97.1% |

처음 세 줄은 외부 카메라와 작업 지시를 사용했다. 마지막 줄에는 손목 영상까지 들어간다. 76.5%에서 97.1%까지 오른 폭을 전부 행동 청크 하나의 효과로 해석하기 어려운 이유다. 이 숫자는 시뮬레이션의 네 과제 묶음에서 낸 평균이다. 앞의 피망 집기 실험에는 별도의 성공 기준과 시행 횟수가 있다. [논문 표 I와 실제 로봇 실험][oft]

같은 A100에서 기존 모델은 약 240 ms에 명령 하나를, 외부 영상 한 장을 쓰는 OFT의 연속 회귀 구성은 약 73 ms에 명령 여덟 개를 만들었다. 후자를 초당 명령 수로 환산하면 약 110개다. 그렇다고 피망을 놓친 장면을 초당 110번 새로 본 것은 아니다. 여덟 개 모두 같은 관측에서 나왔다. [논문 표 II][oft]

그래서 피망을 놓친 실험의 로그에 한 줄을 더 남긴다면 **헛짚은 순간부터 다시 집으러 방향을 바꿀 때까지 걸린 시간**을 고르겠다. 그 사이를 카메라, 추론, 제어기 기록으로 다시 나눠 보면 다음에 손댈 곳이 보인다.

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
