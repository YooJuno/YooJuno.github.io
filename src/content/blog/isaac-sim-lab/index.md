---
title: "Isaac Sim과 Isaac Lab"
slug: "isaac-sim-lab"
date: "2026-12-02"
createdAt: "2026-12-02T11:49:45+09:00"
category: "시스템 통합"
tags:
  - Isaac Sim
  - Isaac Lab
  - Isaac ROS
  - ROS 2
  - Robot Learning
  - Simulation
summary: "Isaac Sim에서 ROS 2 주행을 시험하고 Isaac Lab에서 학습한 정책을 로봇에서 확인하는 과정."
---

Isaac Sim에서 로봇과 센서를 시뮬레이션해 ROS 2 주행 코드를 시험할 수 있다. 로봇의 행동을 학습시킬 때는 Isaac Lab에서 환경을 구성하고 정책을 훈련한다. Isaac ROS는 시뮬레이션과 실제 센서의 데이터를 처리하는 ROS 2 노드를 제공한다. [Isaac Sim 문서][sim], [Isaac Lab 3.0 릴리스][lab-release], [Isaac ROS 5.1 공식 문서][isaac-ros]

![로봇 모델과 환경에서 두 흐름으로 나뉜다. Isaac Sim에서는 물리와 센서를 시뮬레이션해 ROS 2 주행을 검증한다. Isaac Lab에서는 여러 환경에서 정책을 학습하고 평가해 배포한다.](./sim-and-lab-flow.png)

## Isaac Sim의 장면과 센서

OpenUSD 장면에 로봇, 바닥, 조명, 물체를 배치한다. 로봇의 링크와 관절은 물리 엔진에서 움직이고, 충돌 형상과 질량·마찰 설정에 따라 같은 제어 입력에도 움직임이 달라진다. URDF로 로봇을 가져온 뒤에는 관절의 위치와 축, 충돌 형상, 센서가 붙은 프레임부터 확인한다. 카메라나 RTX LiDAR를 같은 장면에 붙이면 영상과 점군을 만들어 인식과 주행에 사용할 수 있다. [Isaac Sim 문서][sim] · [ROS 2와 RTX LiDAR][lidar]

렌더링이 필요한 카메라는 해상도와 발행 주기가 처리량에 영향을 준다. 장애물 탐지의 경우 이미지가 잘 보이는지만 봐서는 시각이 맞는지 확인하기 어렵다. 카메라와 LiDAR의 타임스탬프, 센서 프레임, 물리에서 정한 업데이트 주기를 함께 확인한다. 합성 영상에 분할이나 박스 라벨이 필요하면 Replicator의 주석과 기록 기능을 쓸 수 있다. [카메라와 ROS 2][camera] · [Replicator][replicator]

<figure class="post-figure post-figure--diagram">

![실측 데이터로 재구성한 실내 통로에서 주행하는 흰색 Carter 로봇의 시뮬레이션 장면.](./isaaclab-nurec-carter.webp)

<figcaption>실측 공간을 재구성한 Wormhole 장면에서 Carter의 주행 정책을 학습하는 예제. 공식 시연에서 한 프레임을 발췌했다. <a href="https://isaac-sim.github.io/IsaacLab/v3.0.0/source/policy_deployment/03_compass_with_NuRec/compass_navigation_policy_with_NuRec.html">NVIDIA Isaac Lab, COMPASS와 NuRec</a> · <a href="/content/images/blog/media-licenses/isaac-lab.txt">BSD-3-Clause</a></figcaption>
</figure>

## ROS 2 주행 검증

Isaac Sim의 ROS 2 Bridge가 센서와 로봇 상태를 토픽으로 전달하고, ROS 그래프가 계산한 속도 명령은 다시 시뮬레이션 로봇에 전달된다. 공식 Nova Carter 예제에서는 TF, 오도메트리, 점군을 확인하고 Nav2의 로컬 코스트맵과 목표 주행을 검증한다. 이 예제의 `/scan`은 점군을 `pointcloud_to_laserscan`으로 변환해 만든다. [Nova Carter와 Nav2][nav2-example] · [Isaac Sim ROS 2 Bridge][bridge]

1. **시간과 프레임.** `/clock`을 발행하고 시뮬레이션 시간으로 처리할 ROS 노드의 `use_sim_time`을 맞춘다. 센서 메시지 시각에 `base_link`에서 센서 프레임으로 변환할 수 있는지 확인한다.
2. **센서 입력.** RViz2에서 점군이 로봇에 맞게 움직이는지 보고, 코스트맵에 장애물이 같은 방향과 거리에 찍히는지 확인한다.
3. **명령과 응답.** 작은 속도 명령부터 시작해 로봇의 오도메트리 방향과 이동량을 확인한다. 같은 출발점과 목표를 반복해 도달 여부, 충돌, 재계획 횟수를 비교한다. [Nav2 설정과 실행][nav2-example] · [Isaac Sim ROS 2 튜토리얼][bridge]

<figure class="post-figure">

![Isaac Sim으로 재현한 창고를 세 방향에서 본 이미지와, 검은색 장애물 영역 및 흰색 통로를 구분한 2D 점유 지도.](./dreamernav-sim-warehouse.webp)

<figcaption>DreamerNav 연구에서 Isaac Sim으로 만든 학습용 창고의 세 시점과 2D 점유 지도. 원본을 축소해 WebP로 변환했다. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12510832/#F7">Stuart Shanks 외, DreamerNav 그림 7</a> · <a href="https://www.frontiersin.org/files/Articles/1655171/xml-images/frobt-12-1655171-g005.webp">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

Isaac ROS의 깊이·인지 노드를 연결할 때도 입력 계약은 같다. 카메라 해상도와 `CameraInfo`, 프레임·타임스탬프를 맞춘 뒤 출력이 기존 주행 그래프에 어떻게 연결되는지 확인한다. [Isaac ROS 센서·Sim 실행 환경][ros-setup] · [Isaac ROS 글](/blog/isaac-ros/)

## Isaac Lab의 학습 환경

강화학습 환경은 매 단계 **관측 → 행동 → 물리 진행 → 보상과 종료 판정**을 반복한다. 관측에는 관절 상태, 몸체 속도, 목표 속도 등이 들어갈 수 있다. 행동이 관절 목표라면, 액추에이터 모델이 목표와 현재 상태의 차이를 토크로 바꿔 시뮬레이션을 진행한다. 보상은 목표를 따라가는 정도를 점수로 바꾸고, 종료 조건은 넘어지거나 제한 시간이 지난 환경을 리셋한다. [강화학습 환경][rl] · [액추에이터 모델][actuators]

- **Manager-based 환경**은 관측·행동·보상·이벤트를 각각 설정한다. 기존 주행 과제에서 보상 항목이나 지면 분포만 바꿀 때 편하다.
- **Direct 환경**은 환경 클래스에서 관측·보상·리셋을 직접 구현한다. 각 단계의 로직을 하나의 코드 흐름에서 다룰 수 있다. [Direct 환경과 Manager 환경][mdp]

물리 스텝과 정책 주기는 따로 정한다. 물리를 5 ms마다 진행하고 한 행동을 네 스텝 동안 적용하면 정책은 20 ms마다 갱신된다. 이 예에서는 물리 200 Hz, 정책 50 Hz다. 같은 정책을 다른 시뮬레이터나 로봇에서 실행할 때는 학습에 쓴 정책 주기, 행동 스케일, 관절 순서를 맞춘다. [정책 전이 예제][policy-transfer]

### 속도 추종 과제

`Isaac-Velocity-Rough-G1`은 거친 지면에서 목표 속도를 따라가는 보행 과제다. 몸체의 전후·좌우 속도와 회전 명령, 관절 상태 등을 관측하고, 정책은 관절 목표 위치를 낸다. 보상에는 목표와 실제 전후·좌우 속도의 일치도와 회전 속도의 일치도가 들어간다. 학습 결과를 볼 때는 보상 합계에 더해 속도 오차와 넘어지지 않고 진행한 시간도 비교할 수 있다. [G1 과제 등록][g1] · [공통 관측·행동 설정][velocity] · [G1 지면 과제 보상][rewards]

<figure class="post-figure">

![Isaac Lab에서 높이가 제각각인 블록 모양 지형 위에 배치된 G1 휴머노이드.](./isaaclab-g1-rough.webp)

<figcaption>거친 지면 위의 G1 속도 추종 과제. Isaac Lab 공식 환경 이미지를 축소했다. <a href="https://isaac-sim.github.io/IsaacLab/v3.0.0/source/isaaclab/environments.html">NVIDIA Isaac Lab, G1 Rough 환경</a> · <a href="https://huggingface.co/datasets/nvidia/isaaclab-docs-assets/resolve/f25e304a192f0f9fe7bde6abcb9359bc2c94acfc/environments/previews/locomotion/g1_rough.jpg">원본</a> · <a href="/content/images/blog/media-licenses/isaac-lab.txt">BSD-3-Clause</a></figcaption>
</figure>

기본 학습 환경을 확인할 때는 공식 Cartpole 예제가 작다. 아래는 Linux에서 Git과 `uv`를 준비한 뒤 실행하는 3.0.0 예제다. Newton의 MuJoCo-Warp 경로로 학습하고 Newton GL로 시각화한다. [Isaac Lab 3.0.0 Quickstart][lab-release]

```bash
git clone --branch v3.0.0 --depth 1 https://github.com/isaac-sim/IsaacLab.git
cd IsaacLab
uv run isaaclab train \
  --rl_library rsl_rl \
  --task Isaac-Cartpole \
  --viz newton_gl physics=newton_mjwarp
```

<figure class="post-figure">

![노란 레일 위의 수레에 파란 막대가 서 있고, 뒤쪽에 같은 구조의 수레와 막대가 복제된 Isaac Cartpole 환경.](./isaaclab-cartpole.webp)

<figcaption>수레와 막대가 여러 환경에 복제된 Isaac-Cartpole 과제. 공식 미리보기를 축소했다. <a href="https://isaac-sim.github.io/IsaacLab/v3.0.0/source/isaaclab/environments.html">NVIDIA Isaac Lab, Cartpole 환경</a> · <a href="https://huggingface.co/datasets/nvidia/isaaclab-docs-assets/resolve/f25e304a192f0f9fe7bde6abcb9359bc2c94acfc/environments/previews/classic/cartpole.jpg">원본</a> · <a href="/content/images/blog/media-licenses/isaac-lab.txt">BSD-3-Clause</a></figcaption>
</figure>

## 백엔드와 버전

Isaac Lab 3.0은 물리 백엔드, 렌더러, 시각화 방식을 선택할 수 있다. Newton의 지원 솔버를 사용해 물리를 실행하는 구성, OVPhysX와 OVRTX를 독립 라이브러리로 쓰는 구성, Isaac Sim의 PhysX·RTX·ROS 2 Bridge·Kit을 함께 쓰는 구성이 공식 문서에 있다. 카메라와 접촉 센서, 변형체처럼 과제에 필요한 기능에 따라 가능한 조합이 달라진다. [백엔드와 프리셋][backends]

| 환경 | 공식 문서의 조합 |
| --- | --- |
| Isaac Lab 3.0.0 | 전체 Isaac Sim 구성은 **Sim 6.2**를 사용한다. Python 3.12와 PyTorch 2.11 기반이다. |
| Isaac Lab 2.3.x | 공식 2.3.2 표에는 Sim 4.5·5.0·5.1이 있고, 설치 문서는 5.1을 권장한다. |
| Isaac ROS 5.1의 Sim 예제 | 공식 시작 문서는 **Sim 6.0**에서 ROS 2 Bridge를 설정한다. 시뮬레이터는 x86에서, ROS 노드는 x86이나 대상 Jetson에서 실행하는 구성이 있다. |

[Lab 3.0.0 릴리스][lab-release] · [Lab 2.3.2 호환표][lab-2] · [Isaac ROS 5.1 실행 환경][ros-setup]

2.x 코드를 3.0으로 옮길 때는 쿼터니언 순서를 확인한다. 2.x의 `(w, x, y, z)`가 3.0에서 `(x, y, z, w)`로 바뀌었다. 로봇과 센서 데이터는 `ProxyArray`를 사용하므로 후속 코드에서 `.torch` 또는 `.warp`로 접근한다. [3.0 마이그레이션][migration]

<div id="정책-평가와-실기기-전환" class="post-heading-anchor" aria-hidden="true"></div>

## 정책 평가와 실제 로봇 적용

- **학습 환경.** 질량, 마찰, 센서 노이즈, 초기 자세를 실측 범위에 맞춰 바꿔 본다. 학습에 사용한 환경과 별도로 평가용 설정 및 시드를 저장한다.
- **전이 테스트.** 체크포인트를 다른 지원 백엔드에서 재생해 관측 순서와 행동 스케일, 관절 인덱스, 제어 주기가 같은지 확인한다. Isaac Lab 공식 예제는 PhysX와 Newton 사이에서 속도 추종 정책을 재생하는 절차를 제공한다.
- **로봇 시험.** 센서 지연과 액추에이터 응답을 고려해 실제 로봇에서 명령을 얼마나 안정적으로 추종하는지 확인한다. Isaac ROS Deploy와 연동할 때는 정책을 런타임 형식으로 내보내고 센서 입력과 제어 출력을 로봇 쪽 인터페이스에 맞춘다. [백엔드 전이 가이드][policy-transfer], [Isaac ROS Deploy][deploy]

<figure class="post-figure">

![동일한 계단에서 ANYmal-D를 실행한 두 화면. 왼쪽은 PhysX, 오른쪽은 Newton MJWarp로 표시돼 있다.](./isaaclab-anymal-backend-transfer.webp)

<figcaption>PhysX에서 학습한 ANYmal-D 정책으로 계단을 오르는 모습을 왼쪽 PhysX와 오른쪽 Newton MJWarp에서 비교한 데모. 영상에서 발췌했다. <a href="https://isaac-sim.github.io/IsaacLab/v3.0.0/source/how-to/transfer_policies_between_physx_and_newton.html#transfer-demonstrations">NVIDIA Isaac Lab, 백엔드 간 정책 전이</a> · <a href="/content/images/blog/media-licenses/isaac-lab.txt">BSD-3-Clause</a></figcaption>
</figure>

<figure class="post-figure">

![실제 실내 공간에서 노란색 네 발 로봇 Spot이 판지 상자 주변을 이동한 위치를 한 사진 위에 겹쳐 표시했다.](./dreamernav-spot-real.webp)

<figcaption>실제 실내에서 판지 상자를 피해 움직인 Spot의 위치를 겹쳐 보여주는 DreamerNav 테스트. 원본을 축소했다. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12510832/#F2">Stuart Shanks 외, DreamerNav 그림 2</a> · <a href="https://www.frontiersin.org/files/Articles/1655171/xml-images/frobt-12-1655171-g012.webp">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

관련 글 · [Isaac ROS](/blog/isaac-ros/) · [Nav2 구성과 실행 흐름](/blog/nav2-navigation-study/)

[sim]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/index.html
[lab-release]: https://github.com/isaac-sim/IsaacLab/releases/tag/v3.0.0
[isaac-ros]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/index.html
[lidar]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/tutorial_series/tutorial_ros2_rtx_lidar.html
[camera]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/tutorial_series/tutorial_ros2_camera.html
[replicator]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/replicator_tutorials/index.html
[bridge]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/index.html
[nav2-example]: https://docs.isaacsim.omniverse.nvidia.com/6.2.0/ros2_tutorials/robot_control/tutorial_ros2_navigation.html
[ros-setup]: https://nvidia-isaac-ros.github.io/v/release-5.1/getting_started/index.html
[mdp]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/concepts/task_workflows.html
[rl]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/concepts/reinforcement_learning.html
[actuators]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/concepts/actuators.html
[g1]: https://github.com/isaac-sim/IsaacLab/blob/v3.0.0/source/isaaclab_tasks/isaaclab_tasks/core/velocity/config/g1/__init__.py#L15-L43
[velocity]: https://github.com/isaac-sim/IsaacLab/blob/v3.0.0/source/isaaclab_tasks/isaaclab_tasks/core/velocity/velocity_env_cfg.py#L150-L181
[rewards]: https://github.com/isaac-sim/IsaacLab/blob/v3.0.0/source/isaaclab_tasks/isaaclab_tasks/core/velocity/config/g1/rough_env_cfg.py#L24-L56
[backends]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/concepts/backends_and_presets.html
[lab-2]: https://github.com/isaac-sim/IsaacLab/blob/v2.3.2/README.md#isaac-sim-version-dependency
[migration]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/isaaclab/migrating.html
[policy-transfer]: https://isaac-sim.github.io/IsaacLab/v3.0.0/source/how-to/transfer_policies_between_physx_and_newton.html
[deploy]: https://nvidia-isaac-ros.github.io/v/release-5.1/repositories_and_packages/isaac_ros_deploy/index.html
