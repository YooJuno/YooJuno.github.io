---
title: "GPS·GNSS·RTK"
slug: "gnss-rtk-basics"
date: "2026-11-30"
category: "Perception"
tags:
  - GPS
  - GNSS
  - RTK
  - Localization
summary: "위성 신호로 위치를 구하는 원리, RTK의 반송파 위상과 기준국 차분, 로봇에서 Fixed를 확인하는 방법."
---

야외 로봇을 한곳에 세워 둬도 지도 위의 GNSS 위치는 조금씩 움직인다. 같은 자리에서 RTK 보정을 연결하면 점들이 훨씬 좁게 모일 수 있다. 이 차이를 이해하려면 수신기가 **위성 신호에서 어떤 거리를 읽는지**, 그리고 **근처 기준국의 관측으로 어떤 오차를 줄이는지**부터 보면 된다.

**GNSS**는 위성으로 위치와 시각을 구하는 시스템의 총칭이다. **GPS**는 미국의 GNSS이며 Galileo, GLONASS, BeiDou도 각각 GNSS다. **RTK**는 이런 위성의 신호를 받아 기준국과 함께 처리하는 정밀 측위 기법이다. [GPS.gov의 GNSS 소개](https://www.gps.gov/other-global-navigation-satellite-systems-gnss) · [ESA RTK 원리](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

## 수신기는 위치를 어떻게 구할까

1. **위성 위치를 구한다.** 위성이 방송한 궤도 정보로 신호를 보낼 때의 위성 위치를 계산한다.
2. **위성까지의 거리를 잰다.** 수신기는 위성에서 보낸 코드와 내부에 만든 같은 코드를 맞춰 신호가 얼마나 늦게 도착했는지 읽는다. 이 시간에 빛의 속도를 곱하면 거리를 얻는다. 시계 오차와 대기 지연이 섞여 있어 이 값을 **의사거리**라고 부른다.
3. **여러 거리를 함께 푼다.** 특정 위성에서 같은 거리만큼 떨어진 점들은 구면 위에 있다. 여러 위성의 거리와 잘 맞는 위치를 찾으면서 수신기의 시계 오차도 같이 추정한다.

수신기 시계가 10 ns만 어긋나도 거리에는 약 3 m의 편향이 생긴다. 한 위성 시스템으로 3차원 좌표 `x, y, z`와 수신기 시계 오차까지 풀려면 보통 위성 네 개 이상이 필요하다. 아래 그림의 구면 세 개는 거리로 위치를 좁히는 기하를 보여 준다. [FAA의 GPS 측위 설명](https://www.faa.gov/about/office_org/headquarters_offices/ato/service_units/techops/navservices/gnss/gps/howitworks) · [GPS.gov 삼변측량](https://www.gps.gov/trilateration)

<figure class="post-figure post-figure--diagram">

![세 위성이 각각 만들어 내는 거리 구면과 수신기 위치의 기하학 개념도](./trilateration.png)

<figcaption>거리와 위치의 관계를 보여 주는 그림. 실제 수신기는 거리와 함께 수신기 시계 오차도 계산한다. Trex2001 · PNG 변환. <a href="https://commons.wikimedia.org/wiki/File:GPS_Spheres.svg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## 왜 같은 자리에서 위치가 흔들릴까

의사거리에는 위성의 궤도·시각 오차, 전리층과 대류권을 지나는 동안의 지연, 반사와 수신 잡음이 섞여 있다. 위성이 한쪽 하늘에 몰리면 작은 거리 오차도 특정 방향의 큰 위치 오차로 번질 수 있다. 위성 배치 때문에 거리 오차가 위치 계산에서 얼마나 커질 수 있는지를 나타내는 값이 **DOP**다.

건물 옆에서는 벽에 반사된 신호가 안테나에 닿는다. 특히 직접 경로가 가려지고 반사 경로만 잡히면, 수신기는 더 먼 거리로 해석할 수 있다. 같은 수의 위성을 사용해도 개활지에서와 건물 옆에서 위치가 다르게 흔들리는 이유다. [GPS.gov의 정확도 설명](https://archive.gps.gov/systems/gps/performance/accuracy/)

<figure class="post-figure">

![협곡에서 GPS 수신기에 도달하는 직접 신호와 암벽 반사 신호](./multipath.png)

<figcaption>직접 경로(초록)와 반사 경로(빨강). 합성 Javiersanp, 원자료 Vaughan Weather·NASA·Realbrvhrt. <a href="https://commons.wikimedia.org/wiki/File:Gps-multipath-efect.png">원본과 크레딧</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## RTK가 쓰는 더 촘촘한 눈금

코드로 잰 거리를 이용하면 위성까지의 거리를 대략 알 수 있다. 같은 신호에서 **반송파 위상**을 읽으면 한 파장 안에서 어디에 있는지를 훨씬 촘촘하게 측정할 수 있다.

GPS L1 반송파의 파장은 약 19 cm다. 위상 차가 ¼주기라면, 오차를 생략한 거리 후보는 **19 cm × 정수 주기 수 + 약 4.8 cm** 형태다. 파동은 한 주기마다 반복되므로 위상 관측만으로는 전체 주기 수를 알 수 없다. 처음 신호를 잡을 때 알 수 없는 이 정수를 **정수 모호성**이라고 한다. 코드는 넓은 거리 범위를 잡는 데 쓰이고, 위상은 정수 후보를 좁힌 뒤 위치를 정밀하게 계산하는 데 쓰인다. [ESA의 코드·위상 관측값 설명](https://gssc.esa.int/navipedia/index.php/GNSS_Basic_Observables)

<figure class="post-figure">

![GPS L1 반송파, C/A 의사난수 코드, 항법 데이터, 합성 신호를 쌓아 보여 주는 그림](./gps-signals.png)

<figcaption>GPS L1 신호 구성. 거리 측정에는 코드가 얼마나 늦게 왔는지와 반송파의 위상을 각각 쓸 수 있다. José Caro Ramón. <a href="https://commons.wikimedia.org/wiki/File:GPS_Signals.png">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## 기준국을 같이 쓰면 무엇이 달라질까

**기준국**(Base)은 좌표를 알고 있는 곳에 안테나를 두고, **로버**(Rover)는 위치를 알고 싶은 로봇에 안테나를 둔다. 두 수신기가 같은 시각에 같은 위성을 보면서 각자 코드와 위상을 읽는다. 기준국은 자기 좌표와 관측값을 보내고, 로버는 그 자료를 자신의 관측과 함께 풀어 기준국에서 로버까지의 상대 변위를 구한다. 이 변위를 기준국 좌표에 더하면 로버 좌표가 된다.

같은 위성에 대한 기준국과 로버의 거리 관측에 각각 +2 m의 공통 오차가 들어갔다고 가정해 보자. 두 관측의 차이를 내면 +2 m는 상쇄된다. 기준국과 로버가 가까울수록 대기를 지나며 생긴 오차도 비슷할 가능성이 크다. 로버 옆 벽에서만 생긴 반사는 기준국에 들어오지 않으므로 차분 후에도 남는다.

공통 오차를 줄이면 여러 위성의 코드와 정밀한 위상 관측을 바탕으로 **정수 주기 수와 로버 위치**를 함께 맞춰 볼 수 있다. 수신기는 먼저 주기 수를 실수로 추정하고, 여러 관측에 잘 맞는 정수 조합을 찾아 검증한다. [ESA의 RTK 계산 과정](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

<details>
<summary>이중 차분에서 사라지는 시계 오차</summary>

1. 같은 위성을 본 두 수신기의 관측을 빼면, 두 값에 같은 방향으로 들어간 **위성 시계 오차**가 사라진다.
2. 다른 위성으로 같은 계산을 한 뒤 두 결과를 다시 빼면, 양쪽에 공통으로 남아 있던 **수신기 간 시계 오차**도 사라진다.

두 번의 차분 뒤에도 위치 차이, 정수 모호성, 관측별로 다른 오차는 남는다. 기준국과 로버 사이의 거리인 **기선**이 길어지면 대기 오차가 서로 덜 비슷해진다. [ESA의 이중 차분 식](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

</details>

<figure class="post-figure">

![저수지 옆 삼각대에 설치된 RTK GPS 기준국을 조정하는 USGS 직원](./rtk-base.jpg)

<figcaption>좌표를 알고 있는 지점에 안테나를 고정한 RTK 기준국. Keelin Schaffrath / USGS · 퍼블릭 도메인. <a href="https://www.usgs.gov/media/images/real-time-kinematic-gps-base-station">원본</a></figcaption>
</figure>

## 보정 데이터는 어떻게 도착할까

기준국 자료를 인터넷으로 받는 구성에서는 **RTCM은 메시지 형식**, **NTRIP은 그 메시지를 전달하는 방식**이다. NTRIP의 중계 서버를 **caster**, 서버에서 고르는 스트림 이름을 **mountpoint**라고 한다.

| 흐름 | 전달하는 값 |
| --- | --- |
| 위성 → 기준국과 로봇 | 각 안테나가 직접 받는 위성 신호 |
| 기준국 또는 기준국망 → caster → NTRIP 클라이언트 → GNSS 수신기 | 기준국 좌표와 관측을 담은 RTCM 메시지 |
| 로봇 → 보정 서비스 | 가상 기준국을 만드는 서비스가 요청할 경우, 로봇의 대략적인 위치를 담은 NMEA GGA 메시지 |
| GNSS 수신기 → ROS 드라이버 | 수신기가 계산한 위치와 품질 정보 |

수신기는 안테나가 받은 위성 신호와 인터넷으로 받은 기준국 자료를 합쳐 위치를 계산한다. 국내 서비스의 **CORS**는 상시관측소다. **VRS**는 여러 상시관측소의 데이터를 이용해 로버 근처에 가상 기준국을 만들고, 그 기준국의 자료를 돌려주는 네트워크 RTK 방식이다. [BKG의 NTRIP 설명](https://igs.bkg.bund.de/ntrip/about) · [국토지리정보원 GNSS 서비스포털](https://geodesy.ngii.go.kr/portal/dashboard)

## Float와 Fixed를 어떻게 읽을까

| 상태 | 수신기가 계산한 것 |
| --- | --- |
| Standalone | 수신기 자체의 위성 관측으로 추정한 위치 |
| RTK Float | 기준국 자료를 사용하며 정수 모호성을 실수로 추정한 위치 |
| RTK Fixed | 검증한 정수 모호성 조합을 적용한 위치. 관측 환경과 기준국 좌표가 좋으면 센티미터급 정확도를 얻을 수 있다. |

예를 들어 로봇이 개활지에서 Fixed로 달리다가 건물 옆을 지나며 Float로 바뀔 수 있다. 안테나가 위상을 연속으로 추적하지 못하면 세고 있던 주기가 불연속적으로 바뀔 수 있다. 이를 **사이클 슬립**(cycle slip)이라 하며, 해당 신호의 정수 모호성을 다시 풀어야 한다. [ESA의 RTK 조건](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals) · [NOAA 현장 RTK 가이드](https://www.ngs.noaa.gov/PUBS_LIB/NGSRealTimeUserGuidelines.v2.0.pdf)

- **개활지에서도 Float가 계속된다면** 올바른 mountpoint를 받는지, RTCM이 클라이언트에서 GNSS 수신기까지 들어오는지, 수신기가 보고하는 보정 데이터 나이가 계속 늘어나는지 확인한다.
- **특정 구간에서만 Float로 바뀐다면** 건물·수목 가림과 반사, 기준국과 로버가 함께 보는 신호가 줄었는지 확인한다.
- **Fixed인데 위치가 통째로 밀린다면** 알려진 점에 안테나를 놓아 절대 위치를 비교한다. 예를 들어 위치 로그가 좁게 모여도 그 중심이 기준점에서 동쪽으로 30 cm 떨어져 있다면 동쪽으로 30 cm의 편향이 남는다. 기준국 좌표와 좌표계, 안테나 설치 위치를 점검한다. [NOAA 현장 RTK 가이드](https://www.ngs.noaa.gov/PUBS_LIB/NGSRealTimeUserGuidelines.v2.0.pdf)

## 로봇에서 위치를 쓸 때

- **위치와 품질을 함께 기록한다.** ROS `NavSatFix`는 위경도와 고도, 위치 공분산을 전달한다. 표준 `NavSatStatus`에는 RTK Float·Fixed를 따로 나타내는 필드가 없으므로 수신기 진단도 같이 남긴다. 예를 들어 NovAtel의 GGA 품질값 `4`는 Fixed, `5`는 Float다. [ROS NavSatFix](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatFix.msg) · [ROS NavSatStatus](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatStatus.msg) · [NovAtel GGA 항목](https://docs.novatel.com/OEM7/Content/Logs/GPGGA.htm)
- **지도와 안테나 기준을 맞춘다.** 위경도는 도 단위다. 로봇의 지역 지도에서는 기준점에서 동·북·상으로 몇 미터 떨어져 있는지 나타내는 ENU를 쓸 수 있다. `NavSatFix.altitude`는 WGS 84 타원체고이며, 지오이드 기준의 정표고와 비교할 때는 높이 기준을 변환한다. 수신기가 재는 점은 안테나 위치이므로 차체 중심과의 오프셋도 반영한다. [ESA의 ENU 좌표 변환](https://gssc.esa.int/navipedia/index.php/Transformations_between_ECEF_and_ENU_coordinates) · [ROS NavSatFix](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatFix.msg)
- **이동 방향과 차체 방위를 구분한다.** 단일 안테나의 진행 방향(COG)은 로봇이 이동한 방향을 뜻한다. 멈춰서 차체가 바라보는 방향은 지구 기준으로 정렬된 IMU나 두 안테나의 기선으로 얻을 수 있다.
- **주행 구간에서 다시 확인한다.** 정지한 안테나의 ENU 위치가 얼마나 흩어지는지 보고, 개활지와 건물 옆에서 Fixed 유지율과 재획득 시간을 비교한다. 절대 오차가 필요하면 독립 기준점에서 반복 측정한다.

[다음 글 · Nav2 GPS 주행](/blog/nav2-gps-waypoints/)

<details>
<summary>현장 사진과 관련 용어</summary>

<figure class="post-figure">

![주차장 모서리와 도로 배수구 모서리에서 좌표를 기록하는 GNSS 이동국 안테나](./rtk-field-rover.png)

<figcaption>GNSS 로버로 지점 좌표 측정. USGS · 퍼블릭 도메인. <a href="https://pubs.usgs.gov/publication/dr1230/full#dr1230-fig06">원본</a></figcaption>
</figure>

<figure class="post-figure">

![수목 주변에서 RTK 로버 장비로 현장 측량을 수행하는 사람들](./rtk-forest-rover.jpg)

<figcaption>수목 주변 RTK 측량. North Surveying. <a href="https://commons.wikimedia.org/wiki/File:SmaRTK_GNSS_RTK_Receiver_being_used_to_survey_the_forest_population_in_Switzerland..jpg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</figcaption>
</figure>

<figure class="post-figure post-figure--diagram">

![국내 CORS CCSB 지점의 금속 지지대와 보호 펜스로 둘러싸인 시설](./korea-cors.jpg)

<figcaption>국내 CCSB 상시관측소. Twotwo2019 · 방향 보정 및 축소. <a href="https://commons.wikimedia.org/wiki/File:CORS_field_CCSB-03.jpg">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

<figure class="post-figure">

![프랑스와 인근 지역에 분포한 Centipède GNSS RTK 네트워크 기준국 지도](./centipede-network.png)

<figcaption>Centipède 기준국망(2021). INRAe. <a href="https://commons.wikimedia.org/wiki/File:R%C3%A9seau_GNSS_RTK_Centip%C3%A8de.png">원본과 지도 출처</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

- **DGNSS**는 좁은 의미에서 기준국을 이용한 코드 기반 차분 측위를 가리킨다. **PPK**는 기준국과 로버의 관측을 저장했다가 사후에 처리한다. **PPP**는 정밀 위성 궤도와 시계 정보를 이용해 단일 수신기의 위치를 계산한다. [ESA의 GNSS 보강 방식](https://gssc.esa.int/navipedia/index.php/GNSS_Augmentation) · [ESA의 PPP 설명](https://gssc.esa.int/navipedia/index.php/Precise_Point_Positioning)

</details>

<details>
<summary>GPS 위성 사진과 궤도</summary>

<figure class="post-figure">

![해 질 무렵 미 공군 C-17 수송기와 GPS III 위성의 운송 컨테이너](./gps-iii-transport.jpg)

<figcaption>GPS III SV10 운송 준비. Amanda Flower / U.S. Space Force · 퍼블릭 도메인. <a href="https://www.dvidshub.net/image/9470840/gps-iii-buckley-space-force-base">원본</a></figcaption>
</figure>

<figure class="post-figure">

![GPS, GLONASS, Galileo와 BeiDou 위성 궤도 높이를 다른 지구 궤도와 비교한 그림](./orbit-comparison.png)

<figcaption>위성 궤도 비교. cmglee · PNG 변환. <a href="https://commons.wikimedia.org/wiki/File:Comparison_satellite_navigation_orbits.svg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

<figure class="post-figure post-figure--diagram">

![지구 자전에 따라 위도 45도 관측점에서 보이는 GPS 위성 수가 변하는 애니메이션](./gps-constellation.gif)

<figcaption>초기 GPS 위성 배치. El pak · 퍼블릭 도메인. <a href="https://commons.wikimedia.org/wiki/File:ConstellationGPS.gif">원본</a></figcaption>
</figure>

</details>
