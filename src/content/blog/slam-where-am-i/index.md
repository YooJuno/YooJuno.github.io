---
title: "ORB-SLAM 논문 리뷰"
slug: "slam-where-am-i"
date: "2024-08-30"
updated: "2026-12-31"
category: "Perception"
tags:
  - SLAM
  - ORB-SLAM
  - Localization
  - Mapping
  - Robotics
  - Computer Vision
summary: "단안 카메라의 ORB 특징점으로 자세를 추정하고 지도를 갱신하는 과정. Tracking, Local Mapping, Loop Closing."
---

**ORB-SLAM**은 영상에서 같은 ORB 특징점을 추적해 카메라의 움직임과 주변의 3D 구조를 함께 추정한다. [Mur-Artal 외, 2015](https://arxiv.org/abs/1502.00956)

<dl class="algorithm-io">
<dt>분류</dt><dd>단안 Visual SLAM · 특징점 기반</dd>
<dt>입력</dt><dd>연속 단안 영상, 카메라 내부 파라미터와 왜곡 계수</dd>
<dt>출력</dt><dd>카메라 궤적, 키프레임, 3D 특징점 지도. 단안만으로는 절대 축척을 결정할 수 없다.</dd>
</dl>

## Simultaneous Localization And Mapping

**[Navigation]**

내비게이션은 현재 위치를 알아야 목적지까지의 길을 안내할 수 있다. 처음 들어선 공간을 움직이는 로봇은 자기 위치와 주변 지도가 모두 필요하다. SLAM은 카메라나 LiDAR가 관측한 주변을 지도에 기록하면서, 그 지도에서 로봇의 위치도 함께 추정하는 방법이다.

![](./image.png)

**[So, where am i?]**

나의 위치를 정의하는 것은 얼핏 보면 쉬워 보이지만 실은 상당히 어려운 문제다. 절대적인 위치의 개념은 없으며 우리는 모두 상대적으로 정의되는 위치 개념을 사용하고 있기 때문이다. 또한 “나”의 위치는 지속적으로 변화하고 있다. 그 중 굳이 절대적인 위치 한 곳을 꼽으라면, 본인은 태어난 병원을 그 위치로 정하고 싶다. 그 절대적인 시작 지점으로부터 우리는 상대적인 위치 속에서 살아간다고 생각하기 때문이다. 아래에 나오는 SLAM의 동작 방식 또한 비슷하다.

[상대적 위치]

![](./image_1.png)

[수리적 위치 이지만 전 우주적으로 바라봤을 때는…]

![](./image_2.png)

### 실제 적용 사례

### 1. 자동차

[https://www.youtube.com/watch?v=CRKyXmlUOl0](https://www.youtube.com/watch?v=CRKyXmlUOl0)

### 2. 드론

![](./image_3.png)

### 3. 로봇 청소기

![](./image_4.png)

### 4. 물류, 서빙 로봇

**등 자율형 이동체에서 사용되고 있음**

### SLAM 을 사람에게 적용해보자면…

낯선 마을에서 눈을 뜨면 우선 주변을 둘러보며 내가 어디에 있는지 가늠한다. 골목을 걸으면서 지나온 길을 머릿속에 그린다. 아까 지나친 광장으로 돌아오면 그곳을 기준으로 골목이 어떻게 이어졌는지 다시 맞춰 볼 수 있다. 다음 날 같은 곳에 오면 어제 기억한 지도를 떠올려 위치를 찾는다.

![](./image_5.png)

- **Localization** — 현재 위치를 추정한다.
- **Local Mapping** — 새 관측을 주변 지도에 추가한다.
- **Loop Closure** — 이전에 방문한 곳을 다시 알아보고 지도와 이동 경로의 누적 오차를 줄인다.
- **Relocalization** — 저장한 지도에서 현재 위치를 다시 찾는다.

**[실제 SLAM이 위의 과정을 진행하는 Pipeline]**

![](./image_6.png)

SLAM은 움직이는 동안 위치와 지도를 함께 갱신한다. 기존 지도가 있으면 그 안에서 위치를 다시 찾고, 새 관측으로 지도를 보완할 수도 있다. 아래에서는 카메라 영상을 쓰는 **Visual SLAM**과 LiDAR 점군을 쓰는 **LiDAR SLAM**을 살펴본다.

# Visual SLAM

### 영상 정보를 활용하는 SLAM

[https://youtu.be/DYQ9vp29D84?si=bgMvpdxRGo-uTJWC&t=22](https://youtu.be/DYQ9vp29D84?si=bgMvpdxRGo-uTJWC&t=22)

## Visual SLAM 종류

카메라의 종류에 따라 달라진다

- **Monocular** : 1개의 단안 카메라
- **Stereo** : 2개의 각도가 고정된 카메라(우리 눈과 비슷하다)
- **RGB-D** : Depth 정보를 알 수 있는 카메라

Monocular를 제외한 두 방식은 한 번의 입력으로 깊이 정보를 알 수 있다. 이와는 달리 Monocular는 연속으로 들어오는 이미지들의 관계를 이용하여 깊이 정보를 알아낼 수 있다. 아래에서 살펴볼 SLAM은 Monocular SLAM에 대한 내용이다.

## 이미지 만으로 3차원 정보를 얻는 것이 어떻게 가능한가?

### Image Projection

2D 세계인 이미지와 3D 세계인 실제 세계와의 관계를 설명한다. 아래의 내부·외부 파라미터를 알면 3D 점을 2D 이미지에 투영할 수 있다. 반대로 2D 픽셀에서 3D 점을 구하려면 깊이나 다른 시점의 관측 같은 추가 정보가 필요하다.

![](./image_7.png)

**A : Intrinsic Parameters**

**R : Rotation**

**t : translation**

**x , y (좌항)** : 이미지 플레인 상에 투영된, 3차원 점의 2차원 좌표

**X, Y, Z (우항):** 3차원 점의 좌표

### **1. Intrinsic Parameters**

- 카메라 렌즈 **내부 정보**를 의미함
- 카메라 렌즈의 왜곡을 보정하는데에 사용됨
1. **fx, fy : 초점거리(focal length)**
    - 카메라의 초점거리를 이미지의 가로·세로 픽셀 단위로 표현한 값
    
    ![](./image_8.png)
    

1. **cx, cy : 주점(principal point)**
    - 카메라 렌즈의 중심 즉, 핀홀에서 이미지 센서에 내린 수선의 발의 픽셀좌표.
2. **skew_c : 비대칭계수(skew coefficient)**
    - 이미지 센서의 cell array의 y축이 기울어진 정도
    - 요즘은 공정 기술이 좋아져서 대부분 0의 값을 가짐.
    
    ![](./image_9.png)
    

**Intrinsic Parameters 구하는 방법.**

![](./image_10.png)

- Camera Calibration Tool, OpenCV 등 Camera Intrinsic Parameters를 구해주는 프로그램에 다양한 각도에서 찍힌 checkerboard 사진을 입력하여 알아낼 수 있다.

![](./image_11.png)

[출처] https://darkpgmr.tistory.com/32

### 2. Extrinsic Parameters

- 3차원 상에서 카메라의 회전, 이동 정보
- 초기 값은 0(혹은 단위행렬)으로 설정되며, 초기 정보에 대한 현재의 상대적인 회전, 평행 이동 정보를 갖게 된다.

### **SLAM의 목적 중 하나는 카메라의 위치와 자세를 추정하는 것.**

**즉 Extrinsic Parameters를 알아내기 위해서는 세 가지 성분이 필요하다.**

- Camera Intrinsic Parameters ⇒ 위의 체커보드로 알아낼 수 있음.
- 2D point ⇒ 이미지 상의 점의 좌표로 확인 가능
- **3D point⇒ 이미지들 간의 유사함을 이용하여 상대적인 위치를 추정해나감(Tracking).**

### Triangulation

서로 다른 시점에서 점 P를 바라보는 매칭쌍의 관계를 이용하여 점 P의 3차원 위치 정보를 알아낸다.

![](./image_12.png)

- 두 영상에서 특징점을 뽑고, 같은 3차원 지점을 관측한 특징점 쌍 p1, p2를 찾는다.
- 이 과정을 여러 쌍에 적용해 3차원 점을 복원한다.

<div id="feature-point" class="post-heading-anchor" aria-hidden="true"></div>

### Feature Extraction과 Matching

Computer Vision에서는 특징이 가지는 픽셀을 표현하고 있음.

- **Feature Extraction**
    
    이미지 상에서 특징을 보이는 픽셀을 추출하는 과정이다. 가로등의 꼭지점, 책상의 모서리 등 픽셀 주변의 밝기 변화가 급격하게 나타나는 곳을 Feature라 판단하여 추출한다. Feature는 **Descriptor** 값을 갖고 있으며, Descriptor를 통해 Feature의 구분 및 분류가 가능하다. 추출하는 방식은 다양하며 대표적으로 **ORB, SIFT** 추출 방식이 존재한다.
    
    ![](./image_13.png)
    
    - **SIFT** : 이미지 피라미드를 이용하여 특징점의 크기 변화에도 추출이 용이함.
    - **ORB** : 속도에 중점을 두는 알고리즘으로 비교적 빠른 추출 속도를 보임.
    - **Bag of Words**
        
        추출한 Feature들을 군집화 “**bag**” 안에 분류되어 저장됨. 저장된 Feature는 추후에 SLAM 전반에서 사용됨. 일종의 Database라고 이해하면 쉽다.
        
- **Feature Matching**
    
    추출한 이미지의 Feature를 사용하여 이미지 간의 동일한 Feature를 검출해낸다. Feature는 다른 각도에서 보여도 그 고유함을 잃지 않기 때문에 이미지들 간의 위치 변화로 현재 위치를 추정하는 SLAM에서 빼놓을 수 없는 기술이다.
    
    ![](./image_14.png)
    
    - 위의 사진처럼 Feature 쌍을 추출하여 Triangulation을 거쳐 점 P의 좌표를 얻어낼 수 있다.

이 처럼 **feature**를 추출하여 사용하는 SLAM을 **feature-based SLAM**이라 한다. 이와는 다르게 영상에서 feature를 추출하지 않고 Pixel정보를 그대로 사용하는 방식을 **Direct SLAM**이라 한다. ORB feature를 사용하는 ORB-SLAM은 feature-based SLAM 방식이며 아래에서는 ORB-SLAM에 대해 더 자세히 다룰 예정이다.

![](./image_15.png)

[https://youtu.be/GnuQzP3gty4?si=UZGX4CCgn8pb8-_x&t=134](https://youtu.be/GnuQzP3gty4?si=UZGX4CCgn8pb8-_x&t=134)

[출처]
https://bkshin.tistory.com/entry/OpenCV-27-특징-디스크립터-검출기-SIFT-SURF-ORB

https://searching-fundamental.tistory.com/63

https://blog.naver.com/dnjswns2280/222086846193

https://jaehoon-daddy.tistory.com/42

<div id="perspective-n-points-solvepnp" class="post-heading-anchor" aria-hidden="true"></div>

### Perspective-n-Point (PnP)

**Triangulation**을 통해 알아낸 다수의 3차원 점을 사용하여 3차원 공간에서 카메라의 위치, 자세 성분을 알아낼 수 있다.

![](./image_16.png)

- 주어진 3D 점들과 이들의 2D 이미지 상의 대응점을 기반으로 초기 카메라의 회전과 위치를 추정
- 이 과정은 **“PnP를 푼다”** 라고 불린다 (OpenCV 함수 중 이를 담당하는 **SolvePnP()** 존재)
- SLAM 초기에 **Initial Pose Estimation** 과정에서 입력으로 들어오는 이미지에 대해 사용된다.

[출처]

https://jaehoon-daddy.tistory.com/48

### Bundle Adjustment

초기 위치, 자세 추정이 끝났다면 이 후에 들어오는 전체 이미지에 대한 위치, 자세를 최적화 하여 오차를 수정해야한다. SLAM 에서는 **BA** 방식을 사용하여 3D Point들의 오차와 Camera Parameter의 오차를 줄여나가 위치 및 자세를 최적화 한다.

![](./image_17.png)

## SLAM Pipeline

ORB-SLAM은 추적, 로컬 매핑, 루프 검출을 별도 스레드에서 실행한다.

<div id="tracking-local-mapping-loop-closing-세-개의-쓰레드로-구성" class="post-heading-anchor" aria-hidden="true"></div>

### Tracking · Local Mapping · Loop Closure

![원 논문의 Tracking, Local Mapping, Loop Closing과 공유 지도](./image_6-1.png)

*Mur-Artal, Montiel, Tardós · [ORB-SLAM, 그림 1](https://arxiv.org/pdf/1502.00956#page=4) · IEEE Transactions on Robotics, 2015*

### 1. Tracking

영상에서 특징점을 추출해 카메라 자세를 추정하고, 지도에 추가할 Keyframe을 선별한다.

**1. Keyframe Selection**

- 지도 작성에 쓸 프레임을 골라 **Keyframe**으로 저장한다.
- Keyframe을 선별하는 이유
    
    30 fps 영상에는 10분 동안 18,000프레임이 들어온다. 지도에 쓸 프레임을 선별하면 지도 갱신에 드는 연산량을 줄일 수 있다.
    

**2. Pose Estimation**

- 이전 frame과 현재 frame의 관계를 이용하여 현재 frame의 위치를 추정
- **Tracking Loss**?
    - 이미지의 급격한 변화로 이전 frame과 현재 frame간의 공통점이 없어 위치 추정이 불가능한 상황을 의미함.
    - 이 때에는 **Global Relocalization**을 수행하여 전체 Map에서의 위치를 다시 탐색, Tracking과정을 회복.

[출처] https://www.youtube.com/watch?v=7yH9sQx4trI&list=PLoJdZ7VvEiRNUxlIXlgy7Fh8ziyt4Hw50&index=5&t=69s

[https://youtu.be/CEC5UwPV9gY?si=71fVsdjoCI_4H7B_&t=372](https://youtu.be/CEC5UwPV9gY?si=71fVsdjoCI_4H7B_&t=372)

### 2. Local Mapping

Local Mapping은 새 Keyframe의 관측점과 주변 Keyframe의 자세를 최적화하는 스레드다.

⇒ 생성 중인 Map을 최적화 하는 단계.

1. **Keyframe 입력**
    - Tracking 과정에서 생성된 Keyframe을 입력으로 받는다.
2. **Map point 선별**
    - Tracking 후에 생긴 Map Point와 삽입된 Keyframe을 비교하여 Bad points 제거
        - Bad point? : 흐릿하거나 Tracking에 도움이 되지 못하는 점을 의미
3. **새로운 Map point 생성**
    - 현재 입력 frame과 겹치는 부분이 있는 프레임들을 탐색
    - 두 frame에서 찾은 Map Point 쌍을 사용하여 Triangulation 진행
4. **Local Bundle Adjustment (Local BA)**
    - 현재 Keyframe과 주변 Keyframe의 카메라 위치·자세, 이들이 관측한 3D Map Point를 함께 최적화하여 재투영 오차를 줄인다.
5. **Keyframe 선별**
    - 관측하는 Map Point의 대부분이 다른 Keyframe들에서도 충분히 관측되는 중복 Keyframe을 제거한다.

**⇒ 이 과정을 통해 Map 생성에 유의미한 Keyframe만을 선별하고 Map의 error를 줄여나갈 수 있다.**

[출처] https://www.youtube.com/watch?v=KEKtvMgrDhE&list=PLoJdZ7VvEiRNUxlIXlgy7Fh8ziyt4Hw50&index=6

<div id="3-loop-closing" class="post-heading-anchor" aria-hidden="true"></div>

### 3. Loop Closure

**Place Recognition**으로 이전에 방문한 장소를 찾고, 확인된 재방문 제약으로 지도와 궤적을 보정한다.

- **Place Recognition**
    
    **Visual Vocabulary**를 사용하여 Keyframe에 대한 이미지의 특징을 표현하고, 이를 **Recognition Database**와 비교하여 동일 장소인지 판단.
    
    - **Visual Vocabulary** : 이미지의 특징을 표현한 Data(**Bag of Words** 방법 중 하나)
    - **Recognition Database** : Visual vocabulary를 저장하는 DB

**Loop Closure로 지도에 누적된 오차를 줄인다.**

[https://youtu.be/pRB5YoNmsb0?si=E-h33BORQeR-v7sj&t=195](https://youtu.be/pRB5YoNmsb0?si=E-h33BORQeR-v7sj&t=195)

[https://youtu.be/5zQJG2tFnDs?si=v084hugRC9VO75Sy&t=40](https://youtu.be/5zQJG2tFnDs?si=v084hugRC9VO75Sy&t=40)

- 빨간색 점 : 현재 입력 이미지에서 뽑힌 Feature Point중 Map의 Point와 같은 점들
- 초록색(or 파란색) : 카메라의 경로를 나타내며 정확히는 Keyframe의 위치다.
- 하얀색 점(or 검은색) : Map에 저장된 Map point들

[출처] https://www.youtube.com/watch?v=kupF_cQNgZ4&list=PLoJdZ7VvEiRNUxlIXlgy7Fh8ziyt4Hw50&index=7

## Visual SLAM 총 정리

- SLAM은 입력으로 들어오는 데이터를 사용하여 실시간으로 Map을 생성하고 위치를 추정한다.
- 이전의 입력과 현재 입력을 비교하여 상대적인 현재 위치를 추정한다. 현재 위치를 잃어버리면 Global relocalization을 통해 현재 위치를 지도에서 찾는다.
- 지도는 Keyframe을 선별하여 생성한다. 생성한 지도는 저장했다가 다시 불러올 수 있다.
- 같은 장소를 다시 관측하면 Loop Closure로 누적 오차를 보정한다.

# SfM과의 비교

## What is SfM?

### SfM : Structure from Motion

- SfM은 실제 세계의 객체를 가상의 3차원 공간으로 재구성하는 것이 목적이다.
- 다수의 Image에서 추출한 Feature들의 유사도를 이용하여 Point Cloud를 생성하는 것은 Visual SLAM과 비슷하나 큰 차이점들을 보인다.

|  | 입력 방식 | Real time | 주 목적 |
| --- | --- | --- | --- |
| SfM | 한 번에 입력 | X | 사실적인 3D 재구성 |
| Visual SLAM | 한 장씩 입력 | O | 카메라 위치 추정 및 지도 생성 |

![](./image_18.png)

![](./image_19.png)

**[블랙박스 영상을 활용한 봇들교 3D 복원물]**

![](./image_20.png)

![](./image_21.png)

# LiDAR SLAM

### LiDAR 센서 정보를 입력으로 사용

![](./a77d17f5-a60a-4ba4-9a3a-44af62b32bf8.png)

*Velodyne LiDAR 센서.*

**LiDAR(Light Detection And Ranging) 설명**

- 대상물에 빛을 비추고 돌아오는 소요 시간을 측정하여 거리를 계산.
- 센서를 360도 회전 시켜 3차원 거리 정보를 얻어내는 것이 보통의 **LiDAR** 사용 방식.
- 수직 시야각이 같으면 채널이 많을수록 높이 방향을 더 촘촘하게 샘플링할 수 있다.

## LiDAR 센서를 이용한 SLAM

![](./image_22.png)

![](./image_23.png)

![](./image_24.png)

LiDAR SLAM은 연속으로 얻은 점군을 정합해 센서의 움직임을 추정하고 주변 지도를 갱신한다.
